import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowRight,
  Download,
  LayoutGrid,
  LayoutList,
  Search,
} from "lucide-react";
import {
  getCrmOverview,
  listAdminInquiries,
  updateInquiry,
} from "@/lib/admin/inquiries.functions";
import { InquirySheet } from "@/components/admin/inquiry-sheet";
import {
  OPEN_STAGES,
  PIPELINE_STAGES,
  STATUS_META,
  asStatus,
  effectiveValue,
  endOfToday,
  followUpInfo,
  formatDate,
  formatEUR,
  isUnanswered,
  leadPriority,
  nextStage,
  offerLabel,
  relTime,
  type CrmOverview,
  type InquiryRow,
  type InquiryStatus,
} from "@/lib/admin/crm";

export const Route = createFileRoute("/admin/inquiries/")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Prospects — Volka Admin" },
    ],
  }),
  component: AdminInquiriesIndexPage,
});

type Filter = "open" | "all" | "due" | "unanswered" | "won" | "lost" | "spam";
type View = "pipeline" | "list";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "open", label: "En cours" },
  { id: "due", label: "À relancer" },
  { id: "unanswered", label: "Sans réponse" },
  { id: "won", label: "Gagnés" },
  { id: "lost", label: "Perdus" },
  { id: "spam", label: "Spam" },
  { id: "all", label: "Tous" },
];

function AdminInquiriesIndexPage() {
  const [items, setItems] = React.useState<InquiryRow[]>([]);
  const [overview, setOverview] = React.useState<CrmOverview | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [filter, setFilter] = React.useState<Filter>("open");
  const [view, setView] = React.useState<View>("pipeline");
  const [stageTab, setStageTab] = React.useState<InquiryStatus>("new");
  const [searchTerm, setSearchTerm] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const refreshOverview = React.useCallback(async () => {
    try {
      setOverview(await getCrmOverview({ data: { endOfToday: endOfToday().toISOString() } }));
    } catch {
      /* the KPI strip is a bonus: the list still works without it */
    }
  }, []);

  const fetchInquiries = React.useCallback(async () => {
    try {
      setLoading(true);
      const res = await listAdminInquiries({
        data: {
          status: filter === "due" || filter === "unanswered" ? "open" : filter,
          followUp: filter === "due" || filter === "unanswered" ? filter : undefined,
          endOfToday: endOfToday().toISOString(),
          search: debouncedSearch,
          limit: 300,
        },
      });
      setItems(res.items);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Impossible de charger les prospects.");
    } finally {
      setLoading(false);
    }
  }, [filter, debouncedSearch]);

  React.useEffect(() => {
    void fetchInquiries();
  }, [fetchInquiries]);

  React.useEffect(() => {
    void refreshOverview();
  }, [refreshOverview]);

  const applyUpdate = React.useCallback(
    (row: InquiryRow) => {
      setItems((prev) => prev.map((r) => (r.id === row.id ? row : r)));
      void refreshOverview();
    },
    [refreshOverview],
  );

  const closeSheet = React.useCallback(() => setSelectedId(null), []);

  const advance = async (row: InquiryRow) => {
    const next = nextStage(row.status);
    if (!next) return;
    try {
      applyUpdate(await updateInquiry({ data: { id: row.id, status: next } }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Mise à jour impossible.");
    }
  };

  const selected = items.find((r) => r.id === selectedId) ?? null;

  // Lost and spam have no place on a board.
  const effectiveView: View = filter === "lost" || filter === "spam" ? "list" : view;
  const columns: readonly InquiryStatus[] = filter === "all" ? PIPELINE_STAGES : OPEN_STAGES;
  const byStage = React.useMemo(() => {
    const map = new Map<InquiryStatus, InquiryRow[]>();
    for (const s of columns) map.set(s, []);
    for (const r of items) map.get(asStatus(r.status))?.push(r);
    return map;
  }, [items, columns]);
  const activeTab = columns.includes(stageTab) ? stageTab : columns[0];

  const handleExportCsv = () => {
    if (items.length === 0) return;
    const headers = [
      "ID", "Date", "Étape", "Nom", "Email", "Entreprise", "Téléphone", "Canal", "Offre",
      "Délai", "Budget", "Valeur (€)", "Prochaine relance", "Dernier contact", "Vision",
      "Blocage", "Source", "Langue", "Raison de perte", "Notes",
    ];
    const esc = (v: string | number | null | undefined) =>
      `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = items.map((r) =>
      [
        r.id, r.created_at, STATUS_META[asStatus(r.status)].label, r.name, r.email, r.company,
        r.phone, r.preferred_channel, r.offer, r.timeline, r.budget_range, effectiveValue(r),
        r.follow_up_at, r.last_contacted_at, r.vision, r.challenge, r.referral_source, r.locale,
        r.lost_reason, r.internal_notes,
      ]
        .map(esc)
        .join(","),
    );
    const blob = new Blob(["﻿" + [headers.map(esc).join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `volka-prospects-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const emptyText =
    filter === "due"
      ? "Aucune relance prévue. Fixez une date depuis la fiche d'un prospect."
      : filter === "unanswered"
        ? "Tous les briefs ont reçu une réponse en moins de 48 h."
        : "Aucun prospect trouvé.";

  return (
    <div className="space-y-6 p-4 sm:p-6 md:p-10 lg:p-12">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:pb-8">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-gold-ink">
            Pipeline commercial
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-light sm:text-4xl md:text-5xl">
            Prospects
          </h1>
          <p className="mt-1.5 text-xs text-muted-foreground sm:text-sm">
            Suivez chaque brief reçu via /démarrer, de la première lecture à la signature.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={items.length === 0}
          className="inline-flex w-full items-center justify-center gap-2 rounded-sm border border-border bg-card px-4 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-foreground shadow-xs transition-colors hover:border-gold hover:text-gold-ink active:scale-95 disabled:opacity-40 sm:w-auto"
        >
          <Download className="size-4" />
          <span>Exporter CSV</span>
        </button>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          label="Nouveaux"
          value={overview ? String(overview.counts.new) : "—"}
          note={
            overview
              ? overview.unansweredCount > 0
                ? `${overview.unansweredCount} sans réponse depuis 48 h`
                : "Tout est traité"
              : ""
          }
          alert={!!overview && overview.unansweredCount > 0}
          onClick={() => setFilter("unanswered")}
          active={filter === "unanswered"}
        />
        <Kpi
          label="À relancer"
          value={overview ? String(overview.dueCount) : "—"}
          note={overview ? (overview.dueCount > 0 ? "Aujourd'hui ou en retard" : "Rien d'urgent") : ""}
          alert={!!overview && overview.dueCount > 0}
          onClick={() => setFilter("due")}
          active={filter === "due"}
        />
        <Kpi
          label="Pipeline ouvert"
          value={overview ? formatEUR(overview.openValue) : "—"}
          note={
            overview
              ? `${overview.counts.new + overview.counts.read + overview.counts.replied + overview.counts.proposal} prospects en cours`
              : ""
          }
        />
        <Kpi
          label="Taux de réussite"
          value={overview?.winRate != null ? `${overview.winRate}%` : "—"}
          note={
            overview
              ? overview.avgResponseHours !== null
                ? `Réponse en ${overview.avgResponseHours} h en moyenne`
                : `${overview.counts.won} gagné${overview.counts.won > 1 ? "s" : ""}`
              : ""
          }
        />
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-3 rounded border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full max-w-sm">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Rechercher nom, entreprise, email…"
            aria-label="Rechercher un prospect"
            className="h-11 w-full rounded-sm border border-border bg-card pl-9 pr-4 text-xs focus:border-gold focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto pb-1 lg:flex-initial lg:pb-0">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`min-h-11 shrink-0 rounded-sm px-3.5 text-xs font-medium transition-colors ${
                  filter === f.id
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "border border-border text-muted-foreground hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div
            role="group"
            aria-label="Affichage"
            className="hidden shrink-0 overflow-hidden rounded-sm border border-border md:flex"
          >
            {(
              [
                ["pipeline", "Pipeline", LayoutGrid],
                ["list", "Liste", LayoutList],
              ] as const
            ).map(([id, text, Icon]) => (
              <button
                key={id}
                type="button"
                aria-pressed={effectiveView === id}
                onClick={() => setView(id)}
                className={`inline-flex min-h-11 items-center gap-1.5 px-3 text-xs font-medium transition-colors ${
                  effectiveView === id
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {text}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading && items.length === 0 ? (
        <div className="rounded-sm border border-border bg-card p-10 text-center text-xs text-muted-foreground">
          Chargement des prospects…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-sm border border-border bg-card p-10 text-center text-xs text-muted-foreground">
          {emptyText}
        </div>
      ) : effectiveView === "pipeline" ? (
        <>
          {/* Phones: one stage at a time */}
          <div className="md:hidden">
            <div
              role="tablist"
              aria-label="Étapes du pipeline"
              className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-3"
            >
              {columns.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === s}
                  onClick={() => setStageTab(s)}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-sm border px-3.5 text-xs font-medium transition-colors ${
                    activeTab === s
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  <span className={`size-1.5 rounded-full ${STATUS_META[s].dot}`} aria-hidden="true" />
                  {STATUS_META[s].short}
                  <span className="tabular-nums opacity-70">{byStage.get(s)?.length ?? 0}</span>
                </button>
              ))}
            </div>
            <div role="tabpanel" className="space-y-3">
              {(byStage.get(activeTab) ?? []).length === 0 ? (
                <p className="rounded-sm border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                  Rien à cette étape.
                </p>
              ) : (
                (byStage.get(activeTab) ?? []).map((r) => (
                  <ProspectCard key={r.id} row={r} onOpen={() => setSelectedId(r.id)} onAdvance={() => void advance(r)} />
                ))
              )}
            </div>
          </div>

          {/* Tablet and desktop: the whole board */}
          <div className="no-scrollbar hidden items-start gap-3 overflow-x-auto pb-2 md:flex">
            {columns.map((s) => {
              const rows = byStage.get(s) ?? [];
              const total = rows.reduce((sum, r) => sum + effectiveValue(r), 0);
              return (
                <section
                  key={s}
                  aria-label={STATUS_META[s].label}
                  className="min-w-[250px] flex-1 rounded-sm bg-muted/40 p-2.5"
                >
                  <header className="flex items-center justify-between px-1.5 pb-2.5 pt-1">
                    <div className="flex items-center gap-2">
                      <span className={`size-2 rounded-full ${STATUS_META[s].dot}`} aria-hidden="true" />
                      <h2 className="text-xs font-semibold">{STATUS_META[s].label}</h2>
                      <span className="text-xs tabular-nums text-muted-foreground">{rows.length}</span>
                    </div>
                    {rows.length > 0 && (
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {formatEUR(total)}
                      </span>
                    )}
                  </header>
                  <div className="space-y-2.5">
                    {rows.length === 0 ? (
                      <p className="rounded-sm border border-dashed border-border p-4 text-center text-[11px] text-muted-foreground">
                        Vide
                      </p>
                    ) : (
                      rows.map((r) => (
                        <ProspectCard key={r.id} row={r} onOpen={() => setSelectedId(r.id)} onAdvance={() => void advance(r)} />
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      ) : (
        <>
          {/* List: cards on phones, table from md up */}
          <div className="space-y-3 md:hidden">
            {items.map((r) => (
              <ProspectCard key={r.id} row={r} showStatus onOpen={() => setSelectedId(r.id)} onAdvance={() => void advance(r)} />
            ))}
          </div>
          <div className="hidden overflow-hidden rounded-sm border border-border bg-card shadow-xs md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/40 uppercase tracking-[0.14em] text-muted-foreground">
                <tr>
                  <th scope="col" className="px-5 py-3.5">Prospect</th>
                  <th scope="col" className="px-5 py-3.5">Offre</th>
                  <th scope="col" className="px-5 py-3.5">Valeur</th>
                  <th scope="col" className="px-5 py-3.5">Priorité</th>
                  <th scope="col" className="px-5 py-3.5">Relance</th>
                  <th scope="col" className="px-5 py-3.5">Étape</th>
                  <th scope="col" className="px-5 py-3.5 text-right">
                    <span className="sr-only">Ouvrir</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((r) => {
                  const status = asStatus(r.status);
                  const follow = followUpInfo(r);
                  const priority = leadPriority(r);
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className="cursor-pointer transition-colors hover:bg-muted/20"
                    >
                      <td className="px-5 py-3.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(r.id);
                          }}
                          className="block text-left"
                        >
                          <span className="font-medium text-foreground">{r.name}</span>
                          {r.company && <span className="text-muted-foreground"> · {r.company}</span>}
                          <span className="mt-0.5 block text-[11px] text-muted-foreground">
                            {r.email} · reçu {relTime(r.created_at)}
                          </span>
                        </button>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-medium">{offerLabel(r.offer)}</div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">{r.budget_range}</div>
                      </td>
                      <td className="px-5 py-3.5 tabular-nums">{formatEUR(effectiveValue(r))}</td>
                      <td className="px-5 py-3.5">
                        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${priority.className}`}>
                          {priority.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        {follow ? (
                          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${follow.className}`}>
                            {follow.label}
                          </span>
                        ) : isUnanswered(r) ? (
                          <span className="text-[11px] font-medium text-terracotta">Sans réponse</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${STATUS_META[status].badge}`}>
                          {STATUS_META[status].label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <ArrowRight className="ml-auto size-3.5 text-muted-foreground" aria-hidden="true" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <InquirySheet inquiry={selected} onClose={closeSheet} onUpdated={applyUpdate} />
    </div>
  );
}

function Kpi({
  label,
  value,
  note,
  alert = false,
  active = false,
  onClick,
}: {
  label: string;
  value: string;
  note: string;
  alert?: boolean;
  active?: boolean;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </span>
      <span className="mt-2 block font-display text-3xl font-medium tabular-nums sm:text-4xl">
        {value}
      </span>
      <span className={`mt-1 block min-h-4 text-[11px] ${alert ? "font-medium text-terracotta" : "text-muted-foreground"}`}>
        {note}
      </span>
    </>
  );
  const cls = `rounded-sm border bg-card p-4 text-left shadow-xs sm:p-5 ${
    active ? "border-gold" : "border-border"
  }`;
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`${cls} transition-colors hover:border-gold`}
    >
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function ProspectCard({
  row,
  showStatus = false,
  onOpen,
  onAdvance,
}: {
  row: InquiryRow;
  showStatus?: boolean;
  onOpen: () => void;
  onAdvance: () => void;
}) {
  const status = asStatus(row.status);
  const next = nextStage(status);
  const follow = followUpInfo(row);
  const priority = leadPriority(row);
  const unanswered = !follow && isUnanswered(row);

  return (
    <article className="rounded-sm border border-border bg-card shadow-xs transition-colors hover:border-gold/60">
      <button
        type="button"
        onClick={onOpen}
        className="block w-full p-3.5 text-left"
        aria-label={`Ouvrir ${row.name}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{row.name}</p>
            {row.company && <p className="truncate text-xs text-muted-foreground">{row.company}</p>}
          </div>
          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${priority.className}`}>
            {priority.label}
          </span>
        </div>
        <p className="mt-2 truncate text-xs text-foreground/80">{offerLabel(row.offer)}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium tabular-nums">{formatEUR(effectiveValue(row))}</span>
          {showStatus && (
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${STATUS_META[status].badge}`}>
              {STATUS_META[status].label}
            </span>
          )}
          {follow && (
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${follow.className}`}>
              {follow.label}
            </span>
          )}
          {unanswered && (
            <span className="rounded-full border border-terracotta/30 bg-terracotta/15 px-2 py-0.5 text-[10px] font-semibold text-terracotta">
              Sans réponse
            </span>
          )}
          <span className="ml-auto text-[11px] text-muted-foreground" title={formatDate(row.created_at, true)}>
            {relTime(row.created_at)}
          </span>
        </div>
      </button>
      {next && (
        <button
          type="button"
          onClick={onAdvance}
          className="flex min-h-11 w-full items-center justify-between border-t border-border px-3.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
        >
          <span>Passer à « {STATUS_META[next].short} »</span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </article>
  );
}
