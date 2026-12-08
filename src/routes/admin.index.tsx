import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Briefcase,
  Inbox,
  Plus,
  ArrowRight,
  AlertCircle,
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckCircle2,
} from "lucide-react";
import { getAdminCasesStats } from "@/lib/admin/cases.functions";
import { getCrmOverview } from "@/lib/admin/inquiries.functions";
import { getProspectDashboardTodos } from "@/lib/outreach/prospects.functions";
import type { ProspectTodoItem } from "@/lib/outreach/prospects.server";
import { getAnalyticsOverview, getAnalyticsContent } from "@/lib/analytics/analytics.functions";
import type { AnalyticsOverviewData, ContentPerformanceRow } from "@/lib/analytics/types";
import {
  PIPELINE_STAGES,
  STATUS_META,
  endOfToday,
  formatEUR,
  offerLabel,
  relTime,
  type CrmOverview,
  type CrmTodoItem,
} from "@/lib/admin/crm";

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [{ name: "robots", content: "noindex, nofollow" }, { title: "Dashboard — Volka Admin" }],
  }),
  component: AdminDashboardPage,
});

const REASON: Record<CrmTodoItem["reason"], { label: string; className: string }> = {
  overdue: { label: "Relance en retard", className: "text-terracotta" },
  today: { label: "Relance aujourd'hui", className: "text-gold-ink" },
  unanswered: { label: "Sans réponse", className: "text-terracotta" },
};

function AdminDashboardPage() {
  const [casesStats, setCasesStats] = React.useState<{
    total: number;
    published: number;
    draft: number;
  }>({ total: 0, published: 0, draft: 0 });
  const [crm, setCrm] = React.useState<CrmOverview | null>(null);
  const [prospectTodos, setProspectTodos] = React.useState<ProspectTodoItem[]>([]);
  const [analyticsOverview, setAnalyticsOverview] = React.useState<AnalyticsOverviewData | null>(
    null,
  );
  const [topPosts, setTopPosts] = React.useState<ContentPerformanceRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let mounted = true;

    async function loadData() {
      const endIso = endOfToday().toISOString();
      const [statsRes, crmRes, analyticsRes, contentRes, prospectRes] = await Promise.allSettled([
        getAdminCasesStats(),
        getCrmOverview({ data: { endOfToday: endIso } }),
        getAnalyticsOverview({ data: { days: 7 } }),
        getAnalyticsContent({ data: { days: 7, entityType: "post" } }),
        getProspectDashboardTodos({ data: { endOfToday: endIso } }),
      ]);
      if (!mounted) return;

      if (statsRes.status === "fulfilled") setCasesStats(statsRes.value);
      if (crmRes.status === "fulfilled") {
        setCrm(crmRes.value);
      } else {
        setError(
          crmRes.reason instanceof Error
            ? crmRes.reason.message
            : "Erreur lors du chargement du pipeline",
        );
      }
      if (analyticsRes.status === "fulfilled") setAnalyticsOverview(analyticsRes.value);
      if (contentRes.status === "fulfilled") setTopPosts(contentRes.value.slice(0, 3));
      if (prospectRes.status === "fulfilled") setProspectTodos(prospectRes.value.items);
      setLoading(false);
    }

    void loadData();
    return () => {
      mounted = false;
    };
  }, []);

  const stageMax = crm ? Math.max(1, ...PIPELINE_STAGES.map((s) => crm.counts[s])) : 1;
  const weekMax = crm ? Math.max(1, ...crm.weekly) : 1;
  const openCount = crm
    ? crm.counts.new + crm.counts.read + crm.counts.replied + crm.counts.proposal
    : 0;

  return (
    <div className="p-4 sm:p-6 md:p-10 lg:p-12 space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:pb-8 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-gold-ink">
            Vue d'ensemble
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl md:text-5xl font-light">
            Tableau de bord
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-muted-foreground">
            Ce qui demande votre attention aujourd'hui, l'état du pipeline et l'audience du site.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/admin/inquiries"
            className="inline-flex w-full sm:w-auto justify-center items-center gap-2 rounded-sm bg-primary px-4 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-primary-foreground shadow-xs transition-opacity hover:opacity-90 active:scale-95"
          >
            <Inbox className="size-4 text-gold" />
            <span>Ouvrir le pipeline</span>
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* CRM tiles */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Tile
          label="Nouveaux prospects"
          value={crm ? String(crm.counts.new) : "—"}
          note={
            crm
              ? crm.unansweredCount > 0
                ? `${crm.unansweredCount} sans réponse depuis 48 h`
                : "Tout est traité"
              : ""
          }
          alert={!!crm && crm.unansweredCount > 0}
          to="/admin/inquiries"
        />
        <Tile
          label="À relancer"
          value={crm ? String(crm.dueCount) : "—"}
          note={crm ? (crm.dueCount > 0 ? "Aujourd'hui ou en retard" : "Rien d'urgent") : ""}
          alert={!!crm && crm.dueCount > 0}
          to="/admin/inquiries"
        />
        <Tile
          label="Pipeline ouvert"
          value={crm ? formatEUR(crm.openValue) : "—"}
          note={crm ? `${openCount} prospect${openCount > 1 ? "s" : ""} en cours` : ""}
          to="/admin/inquiries"
        />
        <Tile
          label="Signé"
          value={crm ? formatEUR(crm.wonValue) : "—"}
          note={
            crm
              ? crm.winRate !== null
                ? `Taux de réussite ${crm.winRate}%`
                : "Pas encore de projet clos"
              : ""
          }
          to="/admin/inquiries"
        />
      </div>

      {/* grid-cols-1 + min-w-0: without them a grid column grows to fit its widest text on a phone and the cards get cut off. */}
      <div className="grid grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 sm:space-y-8 lg:col-span-2">
          {/* To handle today */}
          <section
            className="rounded-sm border border-border bg-card p-4 sm:p-6 shadow-xs"
            aria-label="À traiter"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3.5">
              <div className="min-w-0">
                <h2 className="font-display text-xl font-medium">À traiter</h2>
                <p className="text-xs text-muted-foreground">
                  Relances prévues et briefs en attente de réponse
                </p>
              </div>
              <Link
                to="/admin/inquiries"
                className="-my-2 inline-flex min-h-11 shrink-0 items-center text-xs font-medium text-gold-ink hover:underline"
              >
                Voir tout
              </Link>
            </div>

            <div className="mt-1 divide-y divide-border">
              {loading ? (
                <p className="py-8 text-center text-xs text-muted-foreground">Chargement…</p>
              ) : (!crm || crm.todo.length === 0) && prospectTodos.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-10 text-center">
                  <CheckCircle2 className="size-6 text-green-600" aria-hidden="true" />
                  <p className="text-sm font-medium">Rien à traiter pour l'instant</p>
                  <p className="max-w-sm text-xs text-muted-foreground">
                    Fixez une date de relance depuis la fiche d'un prospect ou d'un brief : elle
                    apparaîtra ici le jour venu.
                  </p>
                </div>
              ) : (
                <>
                  {(crm?.todo ?? []).map((item) => (
                    <Link
                      key={item.id}
                      to="/admin/inquiries/$id"
                      params={{ id: item.id }}
                      className="flex min-h-14 items-center gap-3 px-1.5 py-3.5 transition-colors hover:bg-muted/30"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {item.name}
                          {item.company && (
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              · {item.company}
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {offerLabel(item.offer)} · {STATUS_META[item.status].label}
                        </p>
                        <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px] sm:hidden">
                          <span className={`font-semibold ${REASON[item.reason].className}`}>
                            {REASON[item.reason].label}
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            {formatEUR(item.value)} · reçu {relTime(item.created_at)}
                          </span>
                        </p>
                      </div>
                      <div className="hidden shrink-0 text-right sm:block">
                        <p className={`text-xs font-semibold ${REASON[item.reason].className}`}>
                          {REASON[item.reason].label}
                        </p>
                        <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                          {formatEUR(item.value)} · reçu {relTime(item.created_at)}
                        </p>
                      </div>
                      <ArrowRight
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </Link>
                  ))}
                  {prospectTodos.map((p) => (
                    <Link
                      key={`prospect-${p.id}`}
                      to="/admin/prospects"
                      className="flex min-h-14 items-center gap-3 px-1.5 py-3.5 transition-colors hover:bg-muted/30"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {p.name}
                          {p.company && (
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              · {p.company}
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          Prospection · {p.email}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={`text-xs font-semibold ${p.overdue ? "text-terracotta" : "text-gold-ink"}`}
                        >
                          {p.overdue
                            ? "Relance prospect en retard"
                            : "Relance prospect aujourd'hui"}
                        </p>
                      </div>
                      <ArrowRight
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </Link>
                  ))}
                </>
              )}
            </div>
          </section>

          {/* Funnel + volume */}
          <section
            className="rounded-sm border border-border bg-card p-4 sm:p-6 shadow-xs"
            aria-label="Pipeline"
          >
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3.5">
              <div className="min-w-0">
                <h2 className="font-display text-xl font-medium">Pipeline</h2>
                <p className="text-xs text-muted-foreground">
                  {crm && crm.avgResponseHours !== null
                    ? `Première réponse en ${crm.avgResponseHours} h en moyenne`
                    : "Où en sont vos prospects"}
                </p>
              </div>
              {crm && crm.counts.lost > 0 && (
                <span className="shrink-0 text-xs text-muted-foreground">
                  {crm.counts.lost} perdu{crm.counts.lost > 1 ? "s" : ""}
                </span>
              )}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
              <ul className="min-w-0 space-y-3" aria-label="Prospects par étape">
                {PIPELINE_STAGES.map((s) => {
                  const n = crm?.counts[s] ?? 0;
                  return (
                    <li key={s}>
                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-medium">{STATUS_META[s].label}</span>
                        <span className="tabular-nums text-muted-foreground">{n}</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted/60">
                        <div
                          className={`h-full rounded-full transition-[width] duration-500 ${STATUS_META[s].dot}`}
                          style={{
                            width: `${(n / stageMax) * 100}%`,
                            minWidth: n > 0 ? "0.5rem" : 0,
                          }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="min-w-0">
                <p className="text-xs font-medium">Briefs reçus par semaine</p>
                <div
                  className="mt-3 flex h-28 items-end gap-1.5"
                  role="img"
                  aria-label={`Briefs reçus sur 8 semaines : ${crm ? crm.weekly.join(", ") : "aucune donnée"}`}
                >
                  {(crm?.weekly ?? Array.from({ length: 8 }, () => 0)).map((n, i) => (
                    <div key={i} className="flex h-full flex-1 flex-col justify-end gap-1">
                      <span className="text-center text-[10px] tabular-nums text-muted-foreground">
                        {n > 0 ? n : ""}
                      </span>
                      <div
                        className={`w-full rounded-t-sm ${i === 7 ? "bg-primary" : "bg-primary/30"}`}
                        style={{ height: `${Math.max(4, (n / weekMax) * 78)}%` }}
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-1.5 flex justify-between text-[10px] text-muted-foreground">
                  <span>Il y a 8 sem.</span>
                  <span>Cette semaine</span>
                </div>
                {crm && crm.byOffer.length > 0 && (
                  <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
                    Offre la plus demandée :{" "}
                    <span className="font-medium text-foreground">
                      {offerLabel(crm.byOffer[0].offer)}
                    </span>{" "}
                    ({crm.byOffer[0].count})
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Audience */}
          <section
            className="rounded-sm border border-border bg-card p-4 sm:p-6 shadow-xs"
            aria-label="Audience"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex min-w-0 items-start sm:items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-sm bg-pine/10 text-pine shrink-0">
                  <BarChart3 className="size-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-xs uppercase tracking-[0.16em] text-muted-foreground">
                      Audience & Lectures (7 derniers jours)
                    </span>
                    <span className="rounded-full bg-forest px-2 py-0.5 text-[10px] text-mint">
                      Sans cookies
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-display text-2xl font-medium tabular-nums text-forest-black">
                        {analyticsOverview?.current.views ?? 0}
                      </span>
                      <span className="text-xs text-muted-foreground">visites</span>
                      {analyticsOverview && (
                        <span
                          className={`text-xs font-semibold ${
                            analyticsOverview.growth.viewsPercent >= 0
                              ? "text-pine"
                              : "text-terracotta"
                          }`}
                        >
                          {analyticsOverview.growth.viewsPercent > 0 ? "+" : ""}
                          {analyticsOverview.growth.viewsPercent}%
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-display text-2xl font-medium tabular-nums text-forest-black">
                        {analyticsOverview?.current.reads ?? 0}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        lectures complètes ({analyticsOverview?.current.readRate ?? 0}%)
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-display text-2xl font-medium tabular-nums text-forest-black">
                        {analyticsOverview?.current.visitors ?? 0}
                      </span>
                      <span className="text-xs text-muted-foreground">visiteurs</span>
                    </div>
                  </div>
                </div>
              </div>
              <Link
                to="/admin/insights"
                className="inline-flex w-full sm:w-auto justify-center items-center gap-1.5 rounded-sm bg-primary px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-primary-foreground hover:opacity-90 shrink-0 active:scale-95"
              >
                <span>Voir les insights</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </section>
        </div>

        {/* Right column */}
        <div className="min-w-0 space-y-6">
          <div className="rounded-sm border border-border bg-card p-4 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
              <div className="flex min-w-0 items-center gap-2">
                <BookOpen className="size-4 shrink-0 text-gold-ink" />
                <h2 className="font-display text-lg font-medium">Top lectures Journal</h2>
              </div>
              <Link
                to="/admin/insights"
                className="-my-2 inline-flex min-h-11 shrink-0 items-center text-xs text-gold-ink hover:underline"
              >
                Tout voir
              </Link>
            </div>
            <div className="mt-4 space-y-3">
              {topPosts.length > 0 ? (
                topPosts.map((post) => (
                  <div key={post.entityId} className="space-y-1">
                    <div className="flex justify-between gap-2 text-xs">
                      <span className="min-w-0 truncate font-medium text-forest-black">
                        {post.title}
                      </span>
                      <span className="tabular-nums font-semibold text-gold-ink shrink-0">
                        {post.reads} lectures ({post.readRate}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-muted/40 overflow-hidden">
                      <div
                        style={{ width: `${Math.min(100, post.readRate)}%` }}
                        className="h-full rounded-full bg-ochre"
                      />
                    </div>
                  </div>
                ))
              ) : (
                <p className="py-3 text-center text-xs text-muted-foreground">
                  Aucune lecture enregistrée sur les 7 derniers jours.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-sm border border-border bg-card p-4 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h2 className="font-display text-lg font-medium">Études de cas</h2>
              <Link to="/admin/cases" className="text-xs text-gold-ink hover:underline">
                Gérer
              </Link>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-center">
              <div className="rounded-sm bg-muted/40 p-3">
                <p className="font-display text-3xl font-medium tabular-nums">
                  {casesStats.published}
                </p>
                <p className="text-[11px] text-muted-foreground">en ligne</p>
              </div>
              <div className="rounded-sm bg-muted/40 p-3">
                <p className="font-display text-3xl font-medium tabular-nums">{casesStats.draft}</p>
                <p className="text-[11px] text-muted-foreground">
                  brouillon{casesStats.draft > 1 ? "s" : ""}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-sm border border-border bg-card p-4 sm:p-6 shadow-xs">
            <h2 className="font-display text-xl font-medium">Actions rapides</h2>
            <div className="mt-4 space-y-2.5">
              <QuickLink to="/admin/inquiries" label="Gérer les prospects" Icon={Inbox} />
              <Link
                to="/admin/cases/$id"
                params={{ id: "new" }}
                className="flex min-h-[44px] items-center justify-between rounded-sm border border-border p-3 text-xs font-medium uppercase tracking-[0.14em] transition-colors hover:border-gold hover:text-gold-ink active:scale-[0.99]"
              >
                <span>Créer une étude de cas</span>
                <Plus className="size-4" />
              </Link>
              <QuickLink to="/admin/cases" label="Gérer les études de cas" Icon={Briefcase} />
              <QuickLink to="/admin/audits" label="Audits gratuits" Icon={CalendarClock} />
              <a
                href="/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center justify-between rounded-sm border border-border p-3 text-xs font-medium uppercase tracking-[0.14em] transition-colors hover:border-gold hover:text-gold-ink active:scale-[0.99]"
              >
                <span>Voir le site en direct</span>
                <ArrowRight className="size-4" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Tile({
  label,
  value,
  note,
  alert = false,
  to,
}: {
  label: string;
  value: string;
  note: string;
  alert?: boolean;
  to: "/admin/inquiries";
}) {
  return (
    <Link
      to={to}
      className="min-w-0 rounded-sm border border-border bg-card p-3.5 shadow-xs transition-colors hover:border-gold sm:p-5"
    >
      <span className="text-[10px] font-medium uppercase leading-snug tracking-[0.16em] text-muted-foreground">
        {label}
      </span>
      <span className="mt-2 block break-words font-display text-2xl font-medium tabular-nums sm:text-3xl lg:text-4xl">
        {value}
      </span>
      <span
        className={`mt-1 block min-h-4 text-[11px] ${
          alert ? "font-medium text-terracotta" : "text-muted-foreground"
        }`}
      >
        {note}
      </span>
    </Link>
  );
}

function QuickLink({
  to,
  label,
  Icon,
}: {
  to: "/admin/inquiries" | "/admin/cases" | "/admin/audits";
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Link
      to={to}
      className="flex min-h-[44px] items-center justify-between rounded-sm border border-border p-3 text-xs font-medium uppercase tracking-[0.14em] transition-colors hover:border-gold hover:text-gold-ink active:scale-[0.99]"
    >
      <span>{label}</span>
      <Icon className="size-4" />
    </Link>
  );
}
