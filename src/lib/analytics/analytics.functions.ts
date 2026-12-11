import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  logAdminAction,
  requireAnalyticsAuth,
  requireIntegrationsAuth,
} from "@/integrations/supabase/admin-middleware";
import {
  asStatus,
  effectiveValue,
  inquiryLocation,
  normalizeSource,
  offerLabel,
} from "@/lib/admin/crm";
import type {
  AnalyticsFunnelData,
  AnalyticsOverviewData,
  ContentPerformanceRow,
  DailyStatPoint,
  SourcePerformanceRow,
} from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 1000;
const MAX_ROWS = 50_000;
const RAW_RETENTION_DAYS = 30;

/**
 * Reads every row of a query, 1,000 at a time. Supabase silently cuts a plain select at 1,000 rows,
 * which would make busy periods look smaller than they are.
 */
async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error || !data) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return rows;
}

/**
 * Makes sure every finished day of the last 30 has its daily totals. Nothing schedules the rollup
 * by itself, so without this the 7/30/90-day views stay empty. The rollup is idempotent.
 */
async function ensureRecentRollups(
  supabaseAdmin: typeof import("@/integrations/supabase/client.server").supabaseAdmin,
  todayStr: string,
): Promise<void> {
  const first = new Date(Date.now() - RAW_RETENTION_DAYS * DAY_MS).toISOString().slice(0, 10);
  const { data: existing } = await supabaseAdmin
    .from("daily_stats")
    .select("date, updated_at")
    .gte("date", first);
  const done = new Map((existing ?? []).map((r) => [r.date as string, r.updated_at as string]));

  const missing: string[] = [];
  for (let i = 1; i <= RAW_RETENTION_DAYS; i++) {
    const d = new Date(Date.now() - i * DAY_MS).toISOString().slice(0, 10);
    if (d >= todayStr) continue;
    // A day rolled up before it ended would be incomplete: redo it once.
    const updated = done.get(d);
    if (!updated || updated.slice(0, 10) <= d) missing.push(d);
  }
  let failed = false;
  for (const d of missing) {
    const { error } = await supabaseAdmin.rpc("rollup_daily_analytics", { target_date: d });
    if (error) failed = true;
  }
  // The 30-day retention promised in the privacy text: purge only once the totals are safe
  if (!failed) {
    await supabaseAdmin.rpc("purge_old_site_events", { older_than_days: RAW_RETENTION_DAYS });
  }
}

/**
 * Returns traffic overview with comparisons to the previous period (Phase 12a).
 */
export const getAnalyticsOverview = createServerFn({ method: "GET" })
  .middleware([requireAnalyticsAuth])
  .validator((input: unknown) => {
    const parsed = z
      .object({ days: z.number().int().optional() })
      .optional()
      .parse(input ?? {});
    const days = parsed?.days === 30 || parsed?.days === 90 ? parsed.days : 7;
    return { days };
  })
  .handler(async ({ data }) => {
    const { days } = data;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const now = new Date();
    await ensureRecentRollups(supabaseAdmin, now.toISOString().slice(0, 10)).catch((err) => {
      console.error("[Analytics] Rollup catch-up failed:", err);
    });
    const currentStart = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const previousStart = new Date(now.getTime() - 2 * days * 24 * 60 * 60 * 1000);

    const currentStartStr = currentStart.toISOString().slice(0, 10);
    const previousStartStr = previousStart.toISOString().slice(0, 10);

    // 1. Fetch daily stats from daily_stats table
    const { data: dailyRows } = await supabaseAdmin
      .from("daily_stats")
      .select("date, views, visitors, reads, avg_duration_seconds")
      .gte("date", previousStartStr)
      .order("date", { ascending: true });

    // Also fetch raw today's site_events to merge real-time visits before nightly rollup
    const todayStr = now.toISOString().slice(0, 10);
    const todayEvents = await fetchAllRows((from, to) =>
      supabaseAdmin
        .from("site_events")
        .select("event_name, visitor_hash")
        .gte("created_at", todayStr + "T00:00:00Z")
        .order("created_at", { ascending: true })
        .range(from, to),
    );

    const todayViews = todayEvents.filter((e) => e.event_name === "pageview").length;
    const todayVisitors = new Set(todayEvents.map((e) => e.visitor_hash)).size;
    const todayReads = todayEvents.filter((e) => e.event_name === "read").length;

    // Build trend points for current period
    const trendMap = new Map<string, DailyStatPoint>();
    for (let i = 0; i < days; i++) {
      const d = new Date(currentStart.getTime() + (i + 1) * 24 * 60 * 60 * 1000);
      const dateKey = d.toISOString().slice(0, 10);
      trendMap.set(dateKey, {
        date: dateKey,
        views: 0,
        visitors: 0,
        reads: 0,
        avgDurationSeconds: 0,
      });
    }

    let curViews = 0;
    let curVisitors = 0;
    let curReads = 0;
    let curDurSum = 0;
    let curDurCount = 0;

    let prevViews = 0;
    let prevVisitors = 0;
    let prevReads = 0;
    let prevDurSum = 0;
    let prevDurCount = 0;

    (dailyRows ?? []).forEach((row) => {
      const isCurrent = row.date >= currentStartStr && row.date < todayStr;
      const isPrevious = row.date >= previousStartStr && row.date < currentStartStr;

      if (isCurrent) {
        curViews += row.views;
        curVisitors += row.visitors;
        curReads += row.reads;
        if (row.avg_duration_seconds > 0) {
          curDurSum += Number(row.avg_duration_seconds) * row.views;
          curDurCount += row.views;
        }
        if (trendMap.has(row.date)) {
          trendMap.set(row.date, {
            date: row.date,
            views: row.views,
            visitors: row.visitors,
            reads: row.reads,
            avgDurationSeconds: Number(row.avg_duration_seconds) || 0,
          });
        }
      } else if (isPrevious) {
        prevViews += row.views;
        prevVisitors += row.visitors;
        prevReads += row.reads;
        if (row.avg_duration_seconds > 0) {
          prevDurSum += Number(row.avg_duration_seconds) * row.views;
          prevDurCount += row.views;
        }
      }
    });

    // Add today to current period and trend
    curViews += todayViews;
    curVisitors += todayVisitors;
    curReads += todayReads;
    if (trendMap.has(todayStr)) {
      trendMap.set(todayStr, {
        date: todayStr,
        views: todayViews,
        visitors: todayVisitors,
        reads: todayReads,
        avgDurationSeconds: 0,
      });
    }

    const curReadRate = curViews > 0 ? Math.round((curReads / curViews) * 100) : 0;
    const curPagesPerVisit = curVisitors > 0 ? Number((curViews / curVisitors).toFixed(1)) : 1;
    const curAvgDuration = curDurCount > 0 ? Math.round(curDurSum / curDurCount) : 0;

    const prevReadRate = prevViews > 0 ? Math.round((prevReads / prevViews) * 100) : 0;
    const prevPagesPerVisit = prevVisitors > 0 ? Number((prevViews / prevVisitors).toFixed(1)) : 1;
    const prevAvgDuration = prevDurCount > 0 ? Math.round(prevDurSum / prevDurCount) : 0;

    const calcGrowth = (cur: number, prev: number) => {
      // No earlier data to compare with: show no change rather than an invented +100%
      if (prev === 0) return 0;
      return Math.round(((cur - prev) / prev) * 100);
    };

    // 2. Fetch top pages from raw events in the current period
    // Raw events only exist for 30 days, so page and audience details never look further back.
    const detailSince = new Date(
      Math.max(currentStart.getTime(), now.getTime() - RAW_RETENTION_DAYS * DAY_MS),
    ).toISOString();
    const pageEvents = await fetchAllRows((from, to) =>
      supabaseAdmin
        .from("site_events")
        .select("path")
        .eq("event_name", "pageview")
        .gte("created_at", detailSince)
        .order("created_at", { ascending: true })
        .range(from, to),
    );

    const pageCountMap = new Map<string, number>();
    pageEvents.forEach((e) => {
      pageCountMap.set(e.path, (pageCountMap.get(e.path) ?? 0) + 1);
    });

    const totalTrackedViews = pageEvents.length || 1;
    const topPages = Array.from(pageCountMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([path, count]) => ({
        path,
        views: count,
        percent: Math.round((count / totalTrackedViews) * 100),
      }));

    // 3. Fetch top sources from daily_sources
    const { data: sourceRows } = await supabaseAdmin
      .from("daily_sources")
      .select("source, referrer_host, views, visitors, utm_campaign")
      .gte("date", currentStartStr);

    const sourceMap = new Map<
      string,
      { source: string; referrerHost: string; views: number; visitors: number }
    >();
    const campaignMap = new Map<string, { campaign: string; source: string; views: number }>();

    (sourceRows ?? []).forEach((row) => {
      const sKey = `${row.source}|${row.referrer_host}`;
      const existing = sourceMap.get(sKey) ?? {
        source: row.source,
        referrerHost: row.referrer_host,
        views: 0,
        visitors: 0,
      };
      existing.views += row.views;
      existing.visitors += row.visitors;
      sourceMap.set(sKey, existing);

      if (row.utm_campaign) {
        const cKey = `${row.utm_campaign}|${row.source}`;
        const cExisting = campaignMap.get(cKey) ?? {
          campaign: row.utm_campaign,
          source: row.source,
          views: 0,
        };
        cExisting.views += row.views;
        campaignMap.set(cKey, cExisting);
      }
    });

    const topSources = Array.from(sourceMap.values())
      .sort((a, b) => b.views - a.views)
      .slice(0, 8)
      .map((s) => ({
        ...s,
        percent: curViews > 0 ? Math.round((s.views / curViews) * 100) : 0,
      }));

    const topCampaigns = Array.from(campaignMap.values())
      .sort((a, b) => b.views - a.views)
      .slice(0, 5);

    // 4. Fetch devices, countries, languages from recent site_events
    const breakdownEvents = await fetchAllRows((from, to) =>
      supabaseAdmin
        .from("site_events")
        .select("device_class, country, locale")
        .eq("event_name", "pageview")
        .gte("created_at", detailSince)
        .order("created_at", { ascending: true })
        .range(from, to),
    );

    const deviceMap = new Map<string, number>();
    const countryMap = new Map<string, number>();
    const localeMap = new Map<string, number>();
    const totalBreakdown = breakdownEvents.length || 1;

    breakdownEvents.forEach((e) => {
      const dev = e.device_class || "desktop";
      deviceMap.set(dev, (deviceMap.get(dev) ?? 0) + 1);

      const cnt = e.country || "Non détecté";
      countryMap.set(cnt, (countryMap.get(cnt) ?? 0) + 1);

      const loc = (e.locale || "fr").toUpperCase();
      localeMap.set(loc, (localeMap.get(loc) ?? 0) + 1);
    });

    const devices = Array.from(deviceMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([deviceClass, count]) => ({
        deviceClass,
        views: count,
        percent: Math.round((count / totalBreakdown) * 100),
      }));

    const countries = Array.from(countryMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([country, count]) => ({
        country,
        views: count,
        percent: Math.round((count / totalBreakdown) * 100),
      }));

    const languages = Array.from(localeMap.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([locale, count]) => ({
        locale,
        views: count,
        percent: Math.round((count / totalBreakdown) * 100),
      }));

    const result: AnalyticsOverviewData = {
      periodDays: days,
      current: {
        views: curViews,
        visitors: curVisitors,
        reads: curReads,
        readRate: curReadRate,
        pagesPerVisit: curPagesPerVisit,
        avgDurationSeconds: curAvgDuration,
      },
      previous: {
        views: prevViews,
        visitors: prevVisitors,
        reads: prevReads,
        readRate: prevReadRate,
        pagesPerVisit: prevPagesPerVisit,
        avgDurationSeconds: prevAvgDuration,
      },
      growth: {
        viewsPercent: calcGrowth(curViews, prevViews),
        visitorsPercent: calcGrowth(curVisitors, prevVisitors),
        readsPercent: calcGrowth(curReads, prevReads),
      },
      trend: Array.from(trendMap.values()),
      topPages,
      topSources,
      topCampaigns,
      devices,
      countries,
      languages,
    };

    return result;
  });

/**
 * Returns performance metrics for all articles and case studies (Phase 12a).
 */
export const getAnalyticsContent = createServerFn({ method: "GET" })
  .middleware([requireAnalyticsAuth])
  .validator((input: unknown) =>
    z
      .object({
        days: z.number().int().min(1).max(365).default(30),
        entityType: z.enum(["all", "post", "case"]).default("all"),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data }) => {
    const { days, entityType } = data;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    // 1. Fetch content events for the period (raw events are kept 30 days), paged past 1,000 rows
    const events = await fetchAllRows((from, to) => {
      let query = supabaseAdmin
        .from("site_events")
        .select("entity_type, entity_id, event_name, visitor_hash, duration_seconds, source")
        .gte("created_at", sinceDate)
        .in("entity_type", ["post", "case"])
        .not("entity_id", "is", null);
      if (entityType !== "all") {
        query = query.eq("entity_type", entityType);
      }
      return query.order("created_at", { ascending: true }).range(from, to);
    });

    // 2. Aggregate per entity
    interface EntityAgg {
      entityType: "post" | "case";
      entityId: string;
      views: number;
      visitors: Set<string>;
      reads: number;
      durationSum: number;
      durationCount: number;
      ctaClicks: number;
      sources: Map<string, number>;
    }

    const aggMap = new Map<string, EntityAgg>();

    events.forEach((e) => {
      const key = `${e.entity_type}:${e.entity_id}`;
      let item = aggMap.get(key);
      if (!item) {
        item = {
          entityType: e.entity_type as "post" | "case",
          entityId: e.entity_id!,
          views: 0,
          visitors: new Set<string>(),
          reads: 0,
          durationSum: 0,
          durationCount: 0,
          ctaClicks: 0,
          sources: new Map<string, number>(),
        };
        aggMap.set(key, item);
      }

      if (e.event_name === "pageview") {
        item.views += 1;
        if (e.visitor_hash) item.visitors.add(e.visitor_hash);
      } else if (e.event_name === "read") {
        item.reads += 1;
      } else if (e.event_name === "post_cta_click" || e.event_name === "cta_start_click") {
        item.ctaClicks += 1;
      }

      if (e.duration_seconds > 0) {
        item.durationSum += e.duration_seconds;
        item.durationCount += 1;
      }

      const src = e.source || "direct";
      item.sources.set(src, (item.sources.get(src) ?? 0) + 1);
    });

    // 3. Look up titles from posts or cases
    const { data: posts } = await supabaseAdmin.from("posts").select("slug, title");
    const { data: cases } = await supabaseAdmin.from("case_studies").select("slug, client, title");

    const postTitleMap = new Map<string, string>();
    (posts ?? []).forEach((p) => postTitleMap.set(p.slug, p.title));

    const caseTitleMap = new Map<string, string>();
    (cases ?? []).forEach((c) => caseTitleMap.set(c.slug, `${c.client} — ${c.title}`));

    const rows: ContentPerformanceRow[] = Array.from(aggMap.values()).map((item) => {
      const topSrc = Array.from(item.sources.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "direct";
      const title =
        item.entityType === "post"
          ? postTitleMap.get(item.entityId) ?? item.entityId
          : caseTitleMap.get(item.entityId) ?? item.entityId;

      const readRate = item.views > 0 ? Math.round((item.reads / item.views) * 100) : 0;
      const avgDuration = item.durationCount > 0 ? Math.round(item.durationSum / item.durationCount) : 0;

      return {
        entityType: item.entityType,
        entityId: item.entityId,
        title,
        views: item.views,
        visitors: item.visitors.size,
        reads: item.reads,
        readRate,
        avgReadingTimeSeconds: avgDuration,
        ctaClicks: item.ctaClicks,
        topSource: topSrc,
      };
    });

    // Sort by reads descending
    rows.sort((a, b) => b.reads - a.reads || b.views - a.views);

    return rows;
  });

const PATH_OFFERS = /^\/(?:en\/)?(?:offres|offers)(?:\/|$)/;
const PATH_START = /^\/(?:en\/)?(?:start|demarrer)(?:\/|$)/;
const PATH_AUDIT = /^\/(?:en\/)?audit(?:\/|$)/;

/** Turns counted steps into a funnel. Every number is a real count: nothing is estimated or floored. */
function buildFunnelSteps(items: Array<{ key: string; label: string; count: number }>) {
  const first = items[0]?.count ?? 0;
  return items.map((item, idx) => {
    const prev = idx === 0 ? item.count : items[idx - 1]!.count;
    const fromFirst = first > 0 ? Math.min(100, Math.round((item.count / first) * 100)) : 0;
    const fromPrev = prev > 0 ? Math.min(100, Math.round((item.count / prev) * 100)) : 0;
    return {
      stepKey: item.key,
      stepLabel: item.label,
      count: item.count,
      conversionFromFirstPercent: fromFirst,
      conversionFromPreviousPercent: fromPrev,
      dropOffPercent: idx === 0 || prev === 0 ? 0 : Math.max(0, 100 - fromPrev),
    };
  });
}

/**
 * Funnels and lead performance, from real data only.
 *
 * - Journey steps count distinct tab sessions. Raw events are kept 30 days (D18), so the
 *   two funnels look at the last min(days, 30) days; lead breakdowns use the full period.
 * - "Brief envoyé" and the audit steps come from the database tables, so ad blockers and
 *   Do Not Track visitors do not hide them.
 * - Lead sources are the channel recorded on each brief when it was sent.
 */
export const getAnalyticsFunnel = createServerFn({ method: "GET" })
  .middleware([requireAnalyticsAuth])
  .validator((input: unknown) =>
    z
      .object({
        days: z.number().int().min(1).max(365).default(30),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data }) => {
    const { days } = data;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const now = Date.now();
    const funnelDays = Math.min(days, 30);
    const sinceDate = new Date(now - days * DAY_MS).toISOString();
    const funnelSince = new Date(now - funnelDays * DAY_MS).toISOString();
    const funnelSinceMs = now - funnelDays * DAY_MS;

    // 1. Journey events, paged so a busy month is not cut at 1,000 rows
    interface FunnelEvent {
      event_name: string;
      path: string;
      session_id: string | null;
      visitor_hash: string;
      metadata: unknown;
    }
    const events: FunnelEvent[] = [];
    for (let from = 0; from < 30_000; from += 1000) {
      const { data: page, error } = await supabaseAdmin
        .from("site_events")
        .select("event_name, path, session_id, visitor_hash, metadata")
        .gte("created_at", funnelSince)
        .in("event_name", ["pageview", "pricing_view", "start_step_view", "audit_start"])
        .order("created_at", { ascending: true })
        .range(from, from + 999);
      if (error || !page) break;
      events.push(...page);
      if (page.length < 1000) break;
    }

    const visitors = new Set<string>();
    const offerSessions = new Set<string>();
    const startVisits = new Set<string>();
    const auditPage = new Set<string>();
    const auditStart = new Set<string>();
    const deepestStep = new Map<string, number>();

    for (const e of events) {
      const key = e.session_id || e.visitor_hash;
      if (e.event_name === "pageview") {
        visitors.add(key);
        if (PATH_OFFERS.test(e.path)) offerSessions.add(key);
        if (PATH_START.test(e.path)) startVisits.add(key);
        if (PATH_AUDIT.test(e.path)) auditPage.add(key);
      } else if (e.event_name === "pricing_view") {
        offerSessions.add(key);
      } else if (e.event_name === "start_step_view") {
        const raw = Number((e.metadata as Record<string, unknown> | null)?.["step"]);
        const step = Number.isFinite(raw) ? raw : 0;
        deepestStep.set(key, Math.max(deepestStep.get(key) ?? 0, step));
      } else if (e.event_name === "audit_start") {
        auditStart.add(key);
      }
    }
    const reached = (min: number) => [...deepestStep.values()].filter((s) => s >= min).length;

    // 2. Briefs sent, from the table
    const { data: inquiryRows } = await supabaseAdmin
      .from("project_inquiries")
      .select("*")
      .gte("created_at", sinceDate)
      .order("created_at", { ascending: false })
      .limit(1000);
    const leads = (inquiryRows ?? []).filter((r) => r.status !== "spam");
    const briefsInWindow = leads.filter((r) => new Date(r.created_at).getTime() >= funnelSinceMs).length;

    // 3. Free audit, from the tables
    const [auditRequests, auditVerified, auditViewed] = await Promise.all([
      supabaseAdmin
        .from("audit_requests")
        .select("id", { count: "exact", head: true })
        .gte("created_at", funnelSince),
      supabaseAdmin
        .from("audit_requests")
        .select("id", { count: "exact", head: true })
        .gte("created_at", funnelSince)
        .not("verified_at", "is", null),
      supabaseAdmin
        .from("audit_reports")
        .select("id", { count: "exact", head: true })
        .gte("first_viewed_at", funnelSince),
    ]);

    const projectBriefFunnel = buildFunnelSteps([
      { key: "visit", label: "Sessions sur le site", count: visitors.size },
      { key: "offers", label: "Ont consulté les offres", count: offerSessions.size },
      { key: "start_page", label: "Ont ouvert /start", count: startVisits.size },
      { key: "brief_started", label: "Ont commencé le brief", count: deepestStep.size },
      { key: "brief_offer", label: "Sont arrivés à l'offre et au budget", count: reached(2) },
      { key: "brief_contact", label: "Sont arrivés aux coordonnées", count: reached(3) },
      { key: "submit", label: "Briefs envoyés", count: briefsInWindow },
    ]);

    const auditFunnel = buildFunnelSteps([
      { key: "audit_page", label: "Sessions sur /audit", count: auditPage.size },
      { key: "audit_start", label: "Formulaire ouvert", count: auditStart.size },
      { key: "audit_submit", label: "Demandes envoyées", count: auditRequests.count ?? 0 },
      { key: "audit_verified", label: "Email confirmé", count: auditVerified.count ?? 0 },
      { key: "report_view", label: "Rapports consultés", count: auditViewed.count ?? 0 },
    ]);

    // 4. Lead breakdowns over the whole period
    const total = Math.max(1, leads.length);
    const pct = (n: number) => Math.round((n / total) * 100);
    const bySource = new Map<string, number>();
    const byOffer = new Map<string, number>();
    const byPlace = new Map<string, number>();
    const lossMap = new Map<string, number>();
    const perf = new Map<string, SourcePerformanceRow>();

    let newLeads = 0;
    let inConversation = 0;
    let proposalSent = 0;
    let won = 0;
    let lost = 0;
    let responseSum = 0;
    let responseN = 0;

    for (const r of leads) {
      const status = asStatus(r.status);
      const channel = normalizeSource(r.first_source ?? r.first_referrer_host);
      const value = effectiveValue(r);

      bySource.set(channel, (bySource.get(channel) ?? 0) + 1);
      const offer = offerLabel(r.offer || "Non spécifiée");
      byOffer.set(offer, (byOffer.get(offer) ?? 0) + 1);

      const loc = inquiryLocation(r)?.split(/[,/;|]|\s-\s/)[0]?.trim();
      const place = loc ? loc.charAt(0).toUpperCase() + loc.slice(1).toLowerCase() : "Non renseignée";
      byPlace.set(place, (byPlace.get(place) ?? 0) + 1);

      const row =
        perf.get(channel) ??
        ({ source: channel, leads: 0, won: 0, lost: 0, open: 0, wonValue: 0, openValue: 0, winRate: null } satisfies SourcePerformanceRow);
      row.leads += 1;

      if (status === "new") newLeads += 1;
      else if (status === "read" || status === "replied") inConversation += 1;
      else if (status === "proposal") proposalSent += 1;

      if (status === "won") {
        won += 1;
        row.won += 1;
        row.wonValue += value;
      } else if (status === "lost") {
        lost += 1;
        row.lost += 1;
        const reason = r.lost_reason?.trim() || "Non précisée";
        lossMap.set(reason, (lossMap.get(reason) ?? 0) + 1);
      } else {
        row.open += 1;
        row.openValue += value;
      }
      perf.set(channel, row);

      if (r.first_response_at) {
        const hours = (new Date(r.first_response_at).getTime() - new Date(r.created_at).getTime()) / 3_600_000;
        if (hours >= 0) {
          responseSum += hours;
          responseN += 1;
        }
      }
    }

    const ranked = <T extends { count: number }>(rows: T[]) => rows.sort((a, b) => b.count - a.count);

    const sourcePerformance = [...perf.values()]
      .map((row) => ({
        ...row,
        winRate: row.won + row.lost > 0 ? Math.round((row.won / (row.won + row.lost)) * 100) : null,
      }))
      .sort((a, b) => b.wonValue - a.wonValue || b.leads - a.leads)
      .slice(0, 8);

    const result: AnalyticsFunnelData = {
      periodDays: days,
      funnelWindowDays: funnelDays,
      projectBriefFunnel,
      auditFunnel,
      leadsBySource: ranked(
        [...bySource.entries()].map(([source, count]) => ({ source, count, percentage: pct(count) })),
      ),
      leadsByLocation: ranked(
        [...byPlace.entries()].map(([location, count]) => ({ location, count, percentage: pct(count) })),
      ).slice(0, 6),
      leadsByOffer: ranked(
        [...byOffer.entries()].map(([offer, count]) => ({ offer, count, percentage: pct(count) })),
      ),
      sourcePerformance,
      pipelineConversion: {
        newLeads,
        inConversation,
        proposalSent,
        won,
        lost,
        conversionRate: leads.length > 0 ? Math.round((won / leads.length) * 100) : 0,
      },
      lossReasons: ranked([...lossMap.entries()].map(([reason, count]) => ({ reason, count }))),
      avgTimeToReviewHours: responseN > 0 ? Math.round((responseSum / responseN) * 10) / 10 : null,
    };

    return result;
  });

/**
 * Triggers database rollup of analytics and purges events older than 30 days (D18).
 */
export const runAnalyticsMaintenanceAction = createServerFn({ method: "POST" })
  .middleware([requireIntegrationsAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Roll up the last 3 finished days (idempotent), so a missed day is repaired before the purge
    const yesterday = new Date(Date.now() - DAY_MS).toISOString().slice(0, 10);
    let rollupError: { message: string } | null = null;
    for (let i = 1; i <= 3; i++) {
      const d = new Date(Date.now() - i * DAY_MS).toISOString().slice(0, 10);
      const { error } = await supabaseAdmin.rpc("rollup_daily_analytics", { target_date: d });
      if (error) rollupError = error;
    }

    // Purge older than 30 days
    const { data: deletedCount, error: purgeError } = await supabaseAdmin.rpc(
      "purge_old_site_events",
      { older_than_days: 30 },
    );

    await logAdminAction({
      actorId: context.userId,
      action: "analytics.maintenance",
      entity: "site_events",
      diff: {
        rollupTargetDate: yesterday,
        deletedRawEvents: deletedCount ?? 0,
        ok: !rollupError && !purgeError,
      },
    });

    return {
      ok: !rollupError && !purgeError,
      rollupTargetDate: yesterday,
      deletedRawEvents: deletedCount ?? 0,
      error: rollupError?.message || purgeError?.message,
    };
  });

