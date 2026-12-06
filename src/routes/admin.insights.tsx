import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  BarChart3,
  BookOpen,
  TrendingUp,
  TrendingDown,
  Users,
  Eye,
  Download,
  Shield,
  HelpCircle,
  Sparkles,
  Layers,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";

import {
  getAnalyticsOverview,
  getAnalyticsContent,
  getAnalyticsFunnel,
  runAnalyticsMaintenanceAction,
} from "@/lib/analytics/analytics.functions";
import type {
  AnalyticsFunnelData,
  AnalyticsOverviewData,
  ContentPerformanceRow,
} from "@/lib/analytics/types";
import {
  isTrackingOptedOut,
  setTrackingOptOut,
} from "@/lib/analytics/tracker";
import { Button } from "@/components/ui/button";
import { formatEUR } from "@/lib/admin/crm";

export const Route = createFileRoute("/admin/insights")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Statistiques & Mesure d'audience — Volka Admin" },
    ],
  }),
  component: AdminInsightsPage,
});

type TabType = "traffic" | "content" | "funnel";

// Same card everywhere: tighter on a phone, roomier from sm up.
const panel = "rounded-sm border border-border bg-card p-4 shadow-xs sm:p-6";
const panelTitle = "border-b border-border pb-3 font-display text-lg font-medium sm:text-xl";

function TrendDelta({ percent }: { percent: number }) {
  return (
    <span
      className={`inline-flex items-center text-xs font-semibold ${
        percent >= 0 ? "text-pine" : "text-terracotta"
      }`}
    >
      {percent >= 0 ? (
        <TrendingUp className="mr-0.5 size-3" aria-hidden="true" />
      ) : (
        <TrendingDown className="mr-0.5 size-3" aria-hidden="true" />
      )}
      {percent > 0 ? "+" : ""}
      {percent}%
    </span>
  );
}

function KpiCard({
  label,
  icon,
  value,
  suffix,
  note,
}: {
  label: string;
  icon: React.ReactNode;
  value: React.ReactNode;
  suffix?: React.ReactNode;
  note: string;
}) {
  return (
    <div className="min-w-0 rounded-sm border border-border bg-card p-4 shadow-xs sm:p-6">
      <div className="flex items-start justify-between gap-2 text-[10px] uppercase leading-snug tracking-[0.12em] text-muted-foreground sm:text-xs sm:tracking-[0.14em]">
        <span>{label}</span>
        <span className="shrink-0">{icon}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 sm:mt-4">
        <span className="font-display text-3xl font-medium tabular-nums text-forest-black sm:text-4xl">
          {value}
        </span>
        {suffix}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground sm:text-xs">{note}</p>
    </div>
  );
}

/**
 * Daily bars. On a phone a long period (30 or 90 days) scrolls sideways instead of squeezing the bars,
 * and a tap on a day shows its numbers above the chart (a hover tooltip does not exist on a phone).
 */
function TrendChart({ trend }: { trend: AnalyticsOverviewData["trend"] }) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const [activeDate, setActiveDate] = React.useState<string | null>(null);
  const count = trend.length;
  const maxVal = Math.max(10, ...trend.map((t) => Math.max(t.views, t.reads)));
  const active = trend.find((t) => t.date === activeDate) ?? trend[count - 1];
  const labelEvery = count > 45 ? 7 : count > 20 ? 4 : count > 10 ? 2 : 1;

  // Start on the latest days.
  React.useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [count]);

  if (count === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-xs text-muted-foreground">
        Aucune donnée disponible pour cette période.
      </div>
    );
  }

  return (
    <div>
      {active && (
        <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" aria-live="polite">
          <span className="font-semibold tabular-nums text-forest-black">{active.date}</span>
          <span className="inline-flex items-center gap-1.5 text-forest-black">
            <span className="size-2.5 rounded-[2px] bg-pine" aria-hidden="true" />
            {active.views} vues
          </span>
          <span className="inline-flex items-center gap-1.5 text-forest-black">
            <span className="size-2.5 rounded-[2px] bg-ochre" aria-hidden="true" />
            {active.reads} lectures
          </span>
        </p>
      )}
      <div ref={scrollRef} className="no-scrollbar -mx-1 overflow-x-auto px-1">
        <div
          className="flex h-48 items-end gap-1 sm:h-52 sm:gap-2"
          style={{ minWidth: count > 14 ? `${count * 22}px` : undefined }}
        >
          {trend.map((point, i) => {
            const viewHeight = Math.max(4, Math.round((point.views / maxVal) * 100));
            const readHeight = Math.max(2, Math.round((point.reads / maxVal) * 100));
            const isActive = active?.date === point.date;
            const showLabel = (count - 1 - i) % labelEvery === 0;
            return (
              <button
                key={point.date}
                type="button"
                onClick={() => setActiveDate(point.date)}
                onMouseEnter={() => setActiveDate(point.date)}
                aria-label={`${point.date} : ${point.views} vues, ${point.reads} lectures`}
                aria-pressed={isActive}
                className={`flex h-full min-w-0 flex-1 flex-col items-center justify-end rounded-xs ${
                  isActive ? "bg-muted/50" : ""
                }`}
              >
                <span className="flex min-h-0 w-full flex-1 items-end justify-center gap-0.5">
                  <span
                    style={{ height: `${viewHeight}%` }}
                    className="w-full max-w-[14px] rounded-t-[2px] bg-pine"
                  />
                  <span
                    style={{ height: `${readHeight}%` }}
                    className="w-full max-w-[14px] rounded-t-[2px] bg-ochre"
                  />
                </span>
                <span className="mt-1.5 flex h-4 w-full justify-center overflow-visible whitespace-nowrap text-[10px] tabular-nums text-muted-foreground">
                  {showLabel ? point.date.slice(5) : ""}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** One horizontal bar with its label and figure (used for offers, channels, locations). */
function BarRow({
  label,
  figure,
  percent,
  barClass,
}: {
  label: string;
  figure: string;
  percent: number;
  barClass: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="min-w-0 truncate font-medium text-forest-black">{label}</span>
        <span className="shrink-0 font-semibold tabular-nums text-forest-black">{figure}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted/50">
        <div style={{ width: `${percent}%` }} className={`h-full rounded-full ${barClass}`} />
      </div>
    </div>
  );
}

function FunnelSteps({
  steps,
  badgeClass,
  barClass,
  lastBarClass,
}: {
  steps: AnalyticsFunnelData["projectBriefFunnel"];
  badgeClass: string;
  barClass: string;
  lastBarClass?: string;
}) {
  return (
    <ol className="space-y-5">
      {steps.map((step, idx) => (
        <li key={step.stepKey} className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs">
            <div className="flex min-w-0 flex-1 items-center gap-2 basis-40">
              <span
                className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${badgeClass}`}
              >
                {idx + 1}
              </span>
              <span className="font-medium text-forest-black">{step.stepLabel}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2.5">
              <span className="font-semibold tabular-nums text-forest-black">{step.count}</span>
              <span className="w-11 text-right text-[11px] tabular-nums text-muted-foreground">
                {step.conversionFromFirstPercent}%
              </span>
              {step.dropOffPercent > 0 && (
                <span className="rounded-full border border-terracotta/30 bg-terracotta/15 px-2 py-0.5 text-[10px] font-semibold text-terracotta">
                  -{step.dropOffPercent}% abandon
                </span>
              )}
            </div>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-sm bg-muted/40">
            <div
              style={{ width: `${Math.max(2, step.conversionFromFirstPercent)}%` }}
              className={`h-full rounded-sm transition-all duration-500 ${
                lastBarClass && idx === steps.length - 1 ? lastBarClass : barClass
              }`}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

function AdminInsightsPage() {
  const [activeTab, setActiveTab] = React.useState<TabType>("traffic");
  const [periodDays, setPeriodDays] = React.useState<number>(30);
  const [optedOut, setOptedOut] = React.useState<boolean>(false);

  // Data states
  const [loading, setLoading] = React.useState<boolean>(true);
  const [maintenanceRunning, setMaintenanceRunning] = React.useState<boolean>(false);
  const [maintenanceResult, setMaintenanceResult] = React.useState<string | null>(null);

  const [overview, setOverview] = React.useState<AnalyticsOverviewData | null>(null);
  const [contentRows, setContentRows] = React.useState<ContentPerformanceRow[]>([]);
  const [funnelData, setFunnelData] = React.useState<AnalyticsFunnelData | null>(null);
  const [contentFilter, setContentFilter] = React.useState<"all" | "post" | "case">("all");

  React.useEffect(() => {
    setOptedOut(isTrackingOptedOut());
  }, []);

  const handleToggleOptOut = () => {
    const next = !optedOut;
    setTrackingOptOut(next);
    setOptedOut(next);
  };

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [over, cont, fun] = await Promise.all([
        getAnalyticsOverview({ data: { days: periodDays } }),
        getAnalyticsContent({ data: { days: periodDays, entityType: contentFilter } }),
        getAnalyticsFunnel({ data: { days: periodDays } }),
      ]);
      setOverview(over);
      setContentRows(cont);
      setFunnelData(fun);
    } catch (err) {
      console.error("Failed to load analytics:", err);
    } finally {
      setLoading(false);
    }
  }, [periodDays, contentFilter]);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRunMaintenance = async () => {
    setMaintenanceRunning(true);
    setMaintenanceResult(null);
    try {
      const res = await runAnalyticsMaintenanceAction();
      if (res.ok) {
        setMaintenanceResult(
          `Consolidation réussie (${res.rollupTargetDate}). ${res.deletedRawEvents} anciens événements nettoyés.`,
        );
        loadData();
      } else {
        setMaintenanceResult(`Erreur: ${res.error || "Échec de consolidation"}`);
      }
    } catch (err: unknown) {
      setMaintenanceResult(`Erreur: ${err instanceof Error ? err.message : "Échec"}`);
    } finally {
      setMaintenanceRunning(false);
    }
  };

  // CSV Exporters
  const downloadCsv = (filename: string, content: string) => {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportTrafficCsv = () => {
    if (!overview) return;
    const lines = ["Date,Visites (Pageviews),Visiteurs quotidiens,Lectures complètes"];
    overview.trend.forEach((t) => {
      lines.push(`${t.date},${t.views},${t.visitors},${t.reads}`);
    });
    downloadCsv(`volka-trafic-${periodDays}j.csv`, lines.join("\n"));
  };

  const handleExportContentCsv = () => {
    const lines = [
      "Type,Slug,Titre,Vues,Visiteurs,Lectures complètes,Taux de lecture (%),Temps moyen (s),Clics CTA,Source principale",
    ];
    contentRows.forEach((r) => {
      const cleanTitle = `"${r.title.replace(/"/g, '""')}"`;
      lines.push(
        `${r.entityType},${r.entityId},${cleanTitle},${r.views},${r.visitors},${r.reads},${r.readRate},${r.avgReadingTimeSeconds},${r.ctaClicks},${r.topSource}`,
      );
    });
    downloadCsv(`volka-contenu-${periodDays}j.csv`, lines.join("\n"));
  };

  const handleExportFunnelCsv = () => {
    if (!funnelData) return;
    const lines = ["Étape,Volume,Conversion globale (%),Conversion étape (%)"];
    funnelData.projectBriefFunnel.forEach((s) => {
      lines.push(
        `"${s.stepLabel}",${s.count},${s.conversionFromFirstPercent}%,${s.conversionFromPreviousPercent}%`,
      );
    });
    downloadCsv(`volka-entonnoir-${periodDays}j.csv`, lines.join("\n"));
  };

  const formatReadingTime = (seconds: number) =>
    `${Math.floor(seconds / 60)}m ${seconds % 60}s`;

  return (
    <div className="max-w-7xl space-y-6 p-4 sm:space-y-8 sm:p-6 md:p-10 lg:p-12">
      {/* Header */}
      <div className="flex flex-col justify-between gap-5 border-b border-border pb-6 sm:pb-8 md:flex-row md:items-end">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">
              Mesure Première Partie · Sans Cookies (D16, D18)
            </span>
            <span className="rounded-full border border-mint/20 bg-forest px-2.5 py-0.5 text-[10px] font-medium text-mint">
              RGPD & Vie Privée Conforme
            </span>
          </div>
          <h1 className="mt-2 font-display text-3xl font-light sm:text-4xl md:text-5xl">
            Statistiques & Insights
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Visites réelles, lectures qualifiées d'articles et conversion de prospects sans traceur tiers ni bandeau intrusif.
          </p>
        </div>

        {/* Global Controls */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {/* Period selector: full width on a phone */}
          <div
            role="group"
            aria-label="Période"
            className="flex w-full rounded-sm border border-border bg-card p-1 text-xs sm:inline-flex sm:w-auto"
          >
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={periodDays === d}
                onClick={() => setPeriodDays(d)}
                className={`min-h-10 flex-1 rounded-[2px] px-3 py-1.5 font-medium transition-colors sm:min-h-0 sm:flex-none ${
                  periodDays === d
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {d} jours
              </button>
            ))}
          </div>

          {/* Maintenance button */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleRunMaintenance}
            disabled={maintenanceRunning}
            className="min-h-11 flex-1 gap-1.5 text-xs sm:min-h-0 sm:flex-none"
            title="Consolide les agrégats d'hier et purge les événements bruts > 30 jours"
          >
            <RefreshCw className={`size-3.5 ${maintenanceRunning ? "animate-spin text-gold" : ""}`} />
            <span>Consolider</span>
          </Button>

          {/* Opt-out toggle */}
          <button
            type="button"
            onClick={handleToggleOptOut}
            aria-pressed={optedOut}
            className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-sm border px-3 py-1.5 text-xs font-medium transition-all sm:min-h-0 sm:flex-none ${
              optedOut
                ? "border-gold/50 bg-gold/10 text-forest-black"
                : "border-border bg-card text-muted-foreground hover:border-foreground/30"
            }`}
          >
            <Shield className={`size-3.5 ${optedOut ? "text-gold" : "text-muted-foreground"}`} />
            <span>{optedOut ? "Visites exclues" : "Exclure mes visites"}</span>
          </button>
        </div>
      </div>

      {/* Maintenance Notification */}
      {maintenanceResult && (
        <div className="flex items-start gap-3 rounded-sm border border-mint/40 bg-mint/10 p-4 text-xs text-forest">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-pine" />
          <span>{maintenanceResult}</span>
        </div>
      )}

      {/* Accuracy Warning / Disclaimer */}
      <div className="flex items-start gap-3 rounded-sm border border-border/70 bg-card/60 p-4 text-xs text-muted-foreground">
        <HelpCircle className="mt-0.5 size-4 shrink-0 text-gold" />
        <p className="leading-relaxed">
          <strong className="font-medium text-foreground">Borne inférieure et approximation :</strong> Les bloqueurs de scripts et navigateurs économiseurs de données masquent une partie des requêtes, le trafic WhatsApp arrive souvent sans référent direct, et l'empreinte anonyme quotidienne (D18) ne relie pas une même personne entre deux jours distincts. Ces indicateurs mesurent des tendances réelles et fiables plutôt que des unités individuelles.
        </p>
      </div>

      {/* Navigation Tabs */}
      <div className="border-b border-border">
        <nav
          role="tablist"
          aria-label="Sections des statistiques"
          className="no-scrollbar -mx-4 flex items-center gap-5 overflow-x-auto px-4 sm:-mx-1 sm:gap-8 sm:px-1"
        >
          {[
            { id: "traffic", label: "Trafic & Audience", icon: BarChart3 },
            { id: "content", label: "Contenu & Lectures (D17)", icon: BookOpen },
            { id: "funnel", label: "Entonnoir & Prospects", icon: Layers },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id as TabType)}
                className={`flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-1 py-3 text-xs font-medium uppercase tracking-[0.14em] transition-colors ${
                  active
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
                }`}
              >
                <Icon className={`size-4 ${active ? "text-gold" : ""}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ─── TAB 1: TRAFIC ─── */}
      {activeTab === "traffic" && (
        <div className="space-y-6 sm:space-y-8">
          {/* KPI Cards: two per row on a phone */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-6">
            <KpiCard
              label="Visites (pages vues)"
              icon={<Eye className="size-4 text-forest" />}
              value={loading ? "…" : (overview?.current.views ?? 0)}
              suffix={overview && <TrendDelta percent={overview.growth.viewsPercent} />}
              note={`vs ${overview?.previous.views ?? 0} sur la période précédente`}
            />
            <KpiCard
              label="Visiteurs quotidiens"
              icon={<Users className="size-4 text-gold" />}
              value={loading ? "…" : (overview?.current.visitors ?? 0)}
              suffix={overview && <TrendDelta percent={overview.growth.visitorsPercent} />}
              note="Empreinte anonyme quotidienne sha256 (D18)"
            />
            <KpiCard
              label="Lectures complètes"
              icon={<BookOpen className="size-4 text-ochre" />}
              value={loading ? "…" : (overview?.current.reads ?? 0)}
              suffix={
                <span className="text-xs font-semibold text-ochre">
                  ({overview?.current.readRate ?? 0}% taux)
                </span>
              }
              note="Article scrollé >70% + temps qualifié (D17)"
            />
            <KpiCard
              label="Pages / visite"
              icon={<Sparkles className="size-4 text-forest" />}
              value={loading ? "…" : (overview?.current.pagesPerVisit ?? 1)}
              suffix={<span className="text-xs text-muted-foreground">pages</span>}
              note="Profondeur de navigation moyenne"
            />
          </div>

          {/* Daily Trend Chart */}
          <div className={panel}>
            <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div>
                <h3 className="font-display text-lg font-medium sm:text-xl">Évolution quotidienne</h3>
                <p className="text-xs text-muted-foreground">
                  Visites totales et lectures qualifiées jour par jour
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="size-3 rounded-[2px] bg-pine" aria-hidden="true" />
                  <span>Visites</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="size-3 rounded-[2px] bg-ochre" aria-hidden="true" />
                  <span>Lectures complètes</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportTrafficCsv}
                  className="ml-auto min-h-11 gap-1.5 text-xs sm:ml-4 sm:min-h-0"
                >
                  <Download className="size-3.5" />
                  <span>Export CSV</span>
                </Button>
              </div>
            </div>

            <div className="mt-5 sm:mt-8">
              {overview ? (
                <TrendChart trend={overview.trend} />
              ) : (
                <div className="flex h-40 items-center justify-center text-xs text-muted-foreground">
                  {loading ? "Chargement…" : "Aucune donnée disponible pour cette période."}
                </div>
              )}
            </div>
          </div>

          {/* Breakdown Grid: Top Pages & Top Sources */}
          <div className="grid grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-2">
            <div className={panel}>
              <h3 className={panelTitle}>Pages les plus consultées</h3>
              <div className="mt-2 divide-y divide-border/60 sm:mt-4">
                {overview && overview.topPages.length > 0 ? (
                  overview.topPages.map((page) => (
                    <div
                      key={page.path}
                      className="flex items-center justify-between gap-3 rounded-xs py-3 transition-colors hover:bg-ivory/50 sm:px-2"
                    >
                      <span className="min-w-0 flex-1 truncate font-mono text-xs text-forest-black">
                        {page.path}
                      </span>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="text-xs font-semibold tabular-nums text-forest-black">
                          {page.views}
                        </span>
                        <span className="w-10 text-right text-[11px] tabular-nums text-muted-foreground">
                          {page.percent}%
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    Aucune page consultée enregistrée.
                  </p>
                )}
              </div>
            </div>

            <div className={panel}>
              <h3 className={panelTitle}>Canaux d'acquisition & référents</h3>
              <div className="mt-2 divide-y divide-border/60 sm:mt-4">
                {overview && overview.topSources.length > 0 ? (
                  overview.topSources.map((s, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 rounded-xs py-3 transition-colors hover:bg-ivory/50 sm:px-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium capitalize text-forest-black">
                          {s.source}
                        </p>
                        {s.referrerHost && (
                          <p className="truncate font-mono text-[11px] text-muted-foreground">
                            {s.referrerHost}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <div className="text-right">
                          <p className="text-xs font-semibold tabular-nums text-forest-black">
                            {s.views} vues
                          </p>
                          <p className="text-[11px] tabular-nums text-muted-foreground">
                            {s.visitors} visiteurs
                          </p>
                        </div>
                        <span className="w-10 text-right text-[11px] tabular-nums text-muted-foreground">
                          {s.percent}%
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    Aucune source identifiée.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Tertiary Breakdown: Countries, Devices, Languages */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
            {[
              {
                title: "Pays détectés",
                rows: (overview?.countries ?? []).map((c) => ({
                  key: c.country,
                  label: c.country,
                  percent: c.percent,
                })),
              },
              {
                title: "Appareils",
                rows: (overview?.devices ?? []).map((d) => ({
                  key: d.deviceClass,
                  label:
                    d.deviceClass === "mobile"
                      ? "Mobile"
                      : d.deviceClass === "tablet"
                        ? "Tablette"
                        : "Ordinateur",
                  percent: d.percent,
                })),
              },
              {
                title: "Langues (FR / EN)",
                rows: (overview?.languages ?? []).map((l) => ({
                  key: l.locale,
                  label: l.locale,
                  percent: l.percent,
                })),
              },
            ].map((group) => (
              <div key={group.title} className="rounded-sm border border-border bg-card p-4 sm:p-5">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {group.title}
                </span>
                <div className="mt-3 space-y-2 sm:mt-4">
                  {group.rows.length > 0 ? (
                    group.rows.map((row) => (
                      <div key={row.key} className="flex justify-between gap-3 text-xs">
                        <span className="min-w-0 truncate font-medium text-forest-black">
                          {row.label}
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {row.percent}%
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground">—</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── TAB 2: CONTENU & LECTURES (D17) ─── */}
      {activeTab === "content" && (
        <div className="space-y-5 sm:space-y-6">
          <div className="flex flex-col justify-between gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                Filtrer :
              </span>
              {(["all", "post", "case"] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={contentFilter === filter}
                  onClick={() => setContentFilter(filter)}
                  className={`min-h-11 rounded-xs px-3 text-xs font-medium transition-colors sm:min-h-0 sm:px-2.5 sm:py-1 ${
                    contentFilter === filter
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-card text-muted-foreground hover:text-foreground sm:border-transparent"
                  }`}
                >
                  {filter === "all" ? "Tous" : filter === "post" ? "Journal" : "Études de cas"}
                </button>
              ))}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportContentCsv}
              className="min-h-11 w-full gap-1.5 text-xs sm:min-h-0 sm:w-auto"
            >
              <Download className="size-3.5" />
              <span>Exporter CSV Contenu</span>
            </Button>
          </div>

          {contentRows.length === 0 ? (
            <div className="rounded-sm border border-border bg-card p-8 text-center text-xs text-muted-foreground shadow-xs">
              Aucune donnée de lecture enregistrée pour la période sélectionnée.
            </div>
          ) : (
            <>
              {/* Phones: one card per piece of content */}
              <ul className="space-y-3 md:hidden">
                {contentRows.map((row) => (
                  <li
                    key={`${row.entityType}-${row.entityId}`}
                    className="rounded-sm border border-border bg-card p-4 shadow-xs"
                  >
                    <div className="flex items-start gap-2">
                      <span
                        className={`mt-0.5 shrink-0 rounded-xs px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          row.entityType === "post" ? "bg-mint/40 text-pine" : "bg-gold/20 text-ochre"
                        }`}
                      >
                        {row.entityType === "post" ? "Journal" : "Cas"}
                      </span>
                      <p className="min-w-0 flex-1 text-sm font-medium leading-snug text-forest-black">
                        {row.title}
                      </p>
                    </div>
                    <div className="mt-3 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold tabular-nums text-ochre">{row.reads} lectures</span>
                        <span className="font-semibold tabular-nums text-forest-black">{row.readRate}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-mint/30">
                        <div
                          style={{ width: `${Math.min(100, row.readRate)}%` }}
                          className="h-full rounded-full bg-ochre"
                        />
                      </div>
                    </div>
                    <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-3 text-center">
                      <div>
                        <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Vues</dt>
                        <dd className="mt-0.5 text-sm font-semibold tabular-nums">{row.views}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Lecteurs</dt>
                        <dd className="mt-0.5 text-sm font-semibold tabular-nums">{row.visitors}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Clics CTA</dt>
                        <dd className="mt-0.5 text-sm font-semibold tabular-nums text-pine">{row.ctaClicks}</dd>
                      </div>
                    </dl>
                    <p className="mt-3 flex justify-between gap-3 text-[11px] text-muted-foreground">
                      <span>Temps moyen {formatReadingTime(row.avgReadingTimeSeconds)}</span>
                      <span className="truncate capitalize">Source : {row.topSource}</span>
                    </p>
                  </li>
                ))}
              </ul>

              {/* Tablet and desktop: table */}
              <div className="hidden overflow-x-auto rounded-sm border border-border bg-card shadow-xs md:block">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-ivory/60 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">Titre / Sujet</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Vues</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Lecteurs</th>
                      <th scope="col" className="min-w-[200px] px-4 py-3 font-semibold">
                        Taux de lecture complète (D17)
                      </th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Temps moyen</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Clics CTA</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">Source top</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {contentRows.map((row) => (
                      <tr
                        key={`${row.entityType}-${row.entityId}`}
                        className="transition-colors hover:bg-ivory/40"
                      >
                        <td className="max-w-xs px-4 py-3.5 font-medium text-forest-black">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-xs px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                row.entityType === "post"
                                  ? "bg-mint/40 text-pine"
                                  : "bg-gold/20 text-ochre"
                              }`}
                            >
                              {row.entityType === "post" ? "Journal" : "Cas"}
                            </span>
                            <span className="truncate">{row.title}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-forest-black">
                          {row.views}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-muted-foreground">
                          {row.visitors}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold tabular-nums text-ochre">
                                {row.reads} lectures
                              </span>
                              <span className="font-semibold tabular-nums text-forest-black">
                                {row.readRate}%
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-mint/30">
                              <div
                                style={{ width: `${Math.min(100, row.readRate)}%` }}
                                className="h-full rounded-full bg-ochre transition-all duration-500"
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-forest-black">
                          {formatReadingTime(row.avgReadingTimeSeconds)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-pine">
                          {row.ctaClicks}
                        </td>
                        <td className="px-4 py-3.5 text-right capitalize text-muted-foreground">
                          {row.topSource}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* ─── TAB 3: ENTONNOIR & PROSPECTS ─── */}
      {activeTab === "funnel" && (
        <div className="space-y-6 sm:space-y-10">
          {/* Funnel 1: Project Brief (/start) */}
          <div className={panel}>
            <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <div>
                <h3 className="font-display text-lg font-medium sm:text-xl">
                  Entonnoir de conversion — Brief projet (/start)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {funnelData
                    ? `Sessions des ${funnelData.funnelWindowDays} derniers jours, de la découverte à l'envoi du brief. Les événements détaillés ne sont conservés que 30 jours.`
                    : "Parcours visiteur de la découverte jusqu'à l'envoi du brief"}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportFunnelCsv}
                className="min-h-11 w-full shrink-0 gap-1.5 text-xs sm:min-h-0 sm:w-auto"
              >
                <Download className="size-3.5" />
                <span>Export funnel</span>
              </Button>
            </div>

            <div className="mt-6 sm:mt-8">
              {funnelData && (
                <FunnelSteps
                  steps={funnelData.projectBriefFunnel}
                  badgeClass="bg-forest text-mint"
                  barClass="bg-pine/80"
                  lastBarClass="bg-gold"
                />
              )}
            </div>
          </div>

          {/* Funnel 2: Free Audit (/audit) */}
          <div className={panel}>
            <h3 className={panelTitle}>Entonnoir de conversion — Audit gratuit (/audit)</h3>
            <div className="mt-5 sm:mt-6">
              {funnelData && (
                <FunnelSteps
                  steps={funnelData.auditFunnel}
                  badgeClass="bg-mint text-forest-black"
                  barClass="bg-mint"
                />
              )}
            </div>
          </div>

          {/* Pipeline & Inquiry Distribution */}
          <div className="grid grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-2">
            <div className={panel}>
              <h4 className={panelTitle}>Prospects reçus par offre</h4>
              <div className="mt-4 space-y-3">
                {funnelData?.leadsByOffer.map((item) => (
                  <BarRow
                    key={item.offer}
                    label={item.offer}
                    figure={`${item.count} (${item.percentage}%)`}
                    percent={item.percentage}
                    barClass="bg-pine"
                  />
                ))}
              </div>
            </div>

            <div className={panel}>
              <h4 className={panelTitle}>Prospects par canal d'origine</h4>
              <div className="mt-4 space-y-3">
                {funnelData?.leadsBySource.map((item) => (
                  <BarRow
                    key={item.source}
                    label={item.source}
                    figure={`${item.count} (${item.percentage}%)`}
                    percent={item.percentage}
                    barClass="bg-ochre"
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Which channels bring clients */}
          <div className={panel}>
            <h4 className={panelTitle}>Quels canaux amènent des clients</h4>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Canal d'origine enregistré sur chaque brief, avec le montant signé. « Non détecté »
              regroupe les visiteurs qui ont refusé la mesure et les briefs reçus avant ce suivi.
            </p>
            {funnelData && funnelData.sourcePerformance.length > 0 ? (
              <>
                {/* Phones: one card per channel */}
                <ul className="mt-4 space-y-3 md:hidden">
                  {funnelData.sourcePerformance.map((row) => (
                    <li key={row.source} className="rounded-sm border border-border p-3.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate text-sm font-medium text-forest-black">
                          {row.source}
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums">
                          {formatEUR(row.wonValue)}
                        </span>
                      </div>
                      <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
                        <div>
                          <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Briefs</dt>
                          <dd className="mt-0.5 text-sm font-semibold tabular-nums">{row.leads}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Gagnés</dt>
                          <dd className="mt-0.5 text-sm font-semibold tabular-nums">{row.won}</dd>
                        </div>
                        <div>
                          <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">Réussite</dt>
                          <dd className="mt-0.5 text-sm font-semibold tabular-nums">
                            {row.winRate === null ? "—" : `${row.winRate}%`}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">En cours</dt>
                          <dd className="mt-0.5 text-[13px] font-semibold tabular-nums text-muted-foreground">
                            {formatEUR(row.openValue)}
                          </dd>
                        </div>
                      </dl>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                      <tr>
                        <th scope="col" className="py-2.5 pr-4 font-semibold">Canal</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">Briefs</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">Gagnés</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">Réussite</th>
                        <th scope="col" className="px-3 py-2.5 text-right font-semibold">Signé</th>
                        <th scope="col" className="py-2.5 pl-3 text-right font-semibold">En cours</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {funnelData.sourcePerformance.map((row) => (
                        <tr key={row.source}>
                          <td className="py-3 pr-4 font-medium text-forest-black">{row.source}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{row.leads}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{row.won}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                            {row.winRate === null ? "—" : `${row.winRate}%`}
                          </td>
                          <td className="px-3 py-3 text-right font-semibold tabular-nums">
                            {formatEUR(row.wonValue)}
                          </td>
                          <td className="py-3 pl-3 text-right tabular-nums text-muted-foreground">
                            {formatEUR(row.openValue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Aucun brief sur cette période.
              </p>
            )}
          </div>

          {/* Pipeline health and where prospects are based */}
          <div className="grid grid-cols-1 gap-6 sm:gap-8 lg:grid-cols-2">
            <div className={panel}>
              <h4 className={panelTitle}>Pipeline et pertes</h4>
              {funnelData && (
                <div className="mt-4 space-y-4 text-xs">
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-2">
                    {(
                      [
                        ["Nouveaux", funnelData.pipelineConversion.newLeads],
                        ["En échange", funnelData.pipelineConversion.inConversation],
                        ["Devis envoyés", funnelData.pipelineConversion.proposalSent],
                        ["Gagnés", funnelData.pipelineConversion.won],
                        ["Perdus", funnelData.pipelineConversion.lost],
                      ] as const
                    ).map(([label, n]) => (
                      <div key={label} className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="font-semibold tabular-nums">{n}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="leading-relaxed text-muted-foreground">
                    Brief → signature :{" "}
                    <span className="font-semibold text-foreground">
                      {funnelData.pipelineConversion.conversionRate}%
                    </span>
                    {" · "}
                    première réponse en{" "}
                    <span className="font-semibold text-foreground">
                      {funnelData.avgTimeToReviewHours === null
                        ? "—"
                        : `${funnelData.avgTimeToReviewHours} h`}
                    </span>{" "}
                    en moyenne
                  </p>
                  <div className="border-t border-border pt-3">
                    <p className="mb-2 font-medium">Raisons des pertes</p>
                    {funnelData.lossReasons.length > 0 ? (
                      <ul className="space-y-1.5">
                        {funnelData.lossReasons.map((r) => (
                          <li key={r.reason} className="flex justify-between gap-3">
                            <span className="min-w-0 text-muted-foreground">{r.reason}</span>
                            <span className="shrink-0 font-semibold tabular-nums">{r.count}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-muted-foreground">
                        Aucun prospect perdu. Choisissez une raison quand vous en marquez un.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className={panel}>
              <h4 className={panelTitle}>Prospects par localisation</h4>
              <div className="mt-4 space-y-3">
                {funnelData?.leadsByLocation.map((item) => (
                  <BarRow
                    key={item.location}
                    label={item.location}
                    figure={`${item.count} (${item.percentage}%)`}
                    percent={item.percentage}
                    barClass="bg-forest"
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
