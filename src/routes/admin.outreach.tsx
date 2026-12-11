import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  Eye,
  Loader2,
  Mail,
  MessageSquare,
  Pause,
  Phone,
  Play,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { listAdminMailAccounts, listAdminMailTemplates } from "@/lib/admin/mail.functions";
import type { MailAccountSummary } from "@/lib/admin/mail-accounts.server";
import {
  approveOutreachBatch,
  completeAdminManualTask,
  enrollCampaignProspects,
  getAdminCampaignDetail,
  getAdminOutreachMailboxStats,
  listAdminCampaigns,
  listAdminManualTasks,
  previewCampaignEnroll,
  runOutreachQueueNow,
  saveAdminCampaign,
  saveAdminCampaignSteps,
  setAdminCampaignStatus,
} from "@/lib/outreach/campaigns.functions";
import type { ManualTaskItem } from "@/lib/outreach/campaigns.server";
import { listAdminProspects } from "@/lib/outreach/prospects.functions";
import type { ProspectRow } from "@/lib/outreach/prospects.server";

export const Route = createFileRoute("/admin/outreach")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Campagnes Prospection — Volka Admin" },
    ],
  }),
  component: AdminOutreachPage,
});

type CampaignListItem = Awaited<ReturnType<typeof listAdminCampaigns>>[number];
type CampaignDetail = Awaited<ReturnType<typeof getAdminCampaignDetail>>;
type MailboxStat = Awaited<ReturnType<typeof getAdminOutreachMailboxStats>>[number];

const CAMPAIGN_STATUS_LABEL: Record<string, string> = {
  draft: "Brouillon",
  active: "Active",
  paused: "En pause",
  completed: "Terminée",
  archived: "Archivée",
};

const MAILBOX_STATUS_LABEL: Record<string, string> = {
  active: "Active",
  paused: "En pause",
  error: "Erreur",
};

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function AdminOutreachPage() {
  const [campaigns, setCampaigns] = React.useState<CampaignListItem[]>([]);
  const [accounts, setAccounts] = React.useState<MailAccountSummary[]>([]);
  const [mailboxStats, setMailboxStats] = React.useState<MailboxStat[]>([]);
  const [manualTasks, setManualTasks] = React.useState<ManualTaskItem[]>([]);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [loading, setLoading] = React.useState(true);
  const [runningQueue, setRunningQueue] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busyTaskId, setBusyTaskId] = React.useState<string | null>(null);

  // Identité stable : le workspace en dépend dans ses effets de chargement.
  const handleWorkspaceError = React.useCallback((message: string) => {
    setError(message);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const [camps, accs, stats, tasks] = await Promise.all([
        listAdminCampaigns(),
        listAdminMailAccounts(),
        getAdminOutreachMailboxStats(),
        listAdminManualTasks(),
      ]);
      setCampaigns(camps);
      setAccounts(accs);
      setMailboxStats(stats);
      setManualTasks(tasks);
      setSelectedId((prev) => prev ?? camps[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chargement impossible.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setError(null);
    try {
      const created = await saveAdminCampaign({
        data: {
          name: newName.trim(),
          accountIds: accounts.filter((a) => a.status === "active").map((a) => a.id),
          dailyCap: 20,
          sendDays: [1, 2, 3, 4, 5],
          sendWindowStart: "08:30",
          sendWindowEnd: "17:30",
          timezone: "Europe/Paris",
          minGapMinutes: 6,
          requireApproval: true,
          includeUnsubscribe: true,
          postalAddress: "Volka Studio\nCotonou, Accra, Paris, London · hello@volkastudio.com",
        },
      });
      setNewName("");
      setCreating(false);
      setSelectedId(created.id);
      setFeedback(`Campagne « ${created.name} » créée.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Création impossible.");
    }
  };

  const handleRunQueue = async () => {
    setRunningQueue(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await runOutreachQueueNow();
      const summary = `File exécutée : ${res.sent} email(s) envoyé(s), ${res.skipped} en attente, ${res.failed} échec(s)${
        res.buyerEmailsSent > 0 ? `, ${res.buyerEmailsSent} suivi(s) acheteur` : ""
      }.`;
      const details = [...res.notes, ...res.errors.map((e) => `Erreur : ${e}`)];
      setFeedback(details.length > 0 ? `${summary}\n${details.join("\n")}` : summary);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Exécution impossible.");
    } finally {
      setRunningQueue(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-10 lg:p-12 space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-gold">Prospection</p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-light">
            Campagnes & Séquences
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-muted-foreground max-w-2xl">
            Envois ciblés à faible volume, relances stoppées automatiquement sur réponse, tâches
            manuelles WhatsApp et suivi des visites par campagne.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleRunQueue()}
            disabled={runningQueue}
            className="inline-flex h-10 items-center gap-2 rounded-sm border border-border bg-card px-4 text-sm font-medium hover:border-gold hover:text-gold disabled:opacity-50"
          >
            {runningQueue ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
            Exécuter la file
          </button>
          <Button type="button" variant="volka" size="sm" onClick={() => setCreating((v) => !v)}>
            <Plus className="size-3.5 mr-1" /> Nouvelle campagne
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded border border-gold/30 bg-gold/10 p-3 text-xs"
        >
          <Check className="size-4 text-gold shrink-0" />
          <span className="whitespace-pre-line">{feedback}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs underline underline-offset-2"
          >
            Fermer
          </button>
        </div>
      )}

      {creating && (
        <form
          onSubmit={handleCreateCampaign}
          className="flex flex-col gap-3 rounded-lg border border-gold/40 bg-card p-4 sm:flex-row"
        >
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nom de la campagne (ex: Cabinets Architecture FR Q1)"
            className="h-10 flex-1 rounded-sm border border-border bg-background px-3 text-sm"
          />
          <Button type="submit" variant="volka" size="sm">
            Créer la campagne
          </Button>
        </form>
      )}

      {/* Manual Tasks Queue (WhatsApp / Call) + Mailbox Stats */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-sm border border-border bg-card p-4 space-y-3">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
            <MessageSquare className="size-4 text-pine" /> Tâches manuelles dues (
            {manualTasks.length})
          </h2>
          {manualTasks.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Aucune relance WhatsApp ou appel en attente.
            </p>
          ) : (
            <ul className="space-y-2 max-h-64 overflow-y-auto">
              {manualTasks.map((t) => (
                <li
                  key={t.sendId}
                  className="rounded-sm border border-border p-3 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {t.prospect.name} {t.prospect.company ? `· ${t.prospect.company}` : ""}
                    </span>
                    <span className="text-[10px] uppercase text-muted-foreground">
                      {t.campaignName}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap rounded bg-muted/40 p-2 text-[11px]">
                    {t.renderedMessage}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {t.whatsappUrl && (
                      <a
                        href={t.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-sm border border-pine/40 bg-pine/10 px-2.5 text-xs font-medium text-pine"
                      >
                        <MessageSquare className="size-3.5" /> Ouvrir WhatsApp
                      </a>
                    )}
                    {t.stepType === "manual_call" && t.prospect.phone && (
                      <a
                        href={`tel:${t.prospect.phone}`}
                        className="inline-flex h-8 items-center gap-1 rounded-sm border border-border px-2.5 text-xs"
                      >
                        <Phone className="size-3.5" /> {t.prospect.phone}
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={busyTaskId === t.sendId}
                      onClick={async () => {
                        if (busyTaskId) return;
                        setBusyTaskId(t.sendId);
                        setError(null);
                        try {
                          await completeAdminManualTask({ data: { sendId: t.sendId } });
                          await load();
                        } catch (err) {
                          setError(errorMessage(err, "Impossible de valider la tâche."));
                        } finally {
                          setBusyTaskId(null);
                        }
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-sm bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-50"
                    >
                      {busyTaskId === t.sendId ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Check className="size-3.5" />
                      )}{" "}
                      Marquer fait
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-sm border border-border bg-card p-4 space-y-3">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
            <Mail className="size-4 text-gold" /> Santé des boîtes d'envoi
          </h2>
          {mailboxStats.length === 0 ? (
            <p className="text-xs text-muted-foreground">Aucune boîte mail configurée.</p>
          ) : (
            <div className="space-y-2">
              {mailboxStats.map((m) => (
                <div
                  key={m.accountId}
                  className="flex items-center justify-between gap-3 rounded-sm border border-border p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium truncate">{m.email}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Aujourd'hui : {m.sentToday}/{m.effectiveDailyLimit} · Total : {m.totalSent} ·
                      Réponses : {m.replied}
                    </p>
                    {m.pauseReason && (
                      <p className="text-[11px] text-terracotta">{m.pauseReason}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-semibold ${m.bounceRate >= 3 ? "text-destructive" : "text-foreground"}`}
                    >
                      {m.bounceRate}% rebonds
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {MAILBOX_STATUS_LABEL[m.status] ?? m.status}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Campaign list + selected campaign workspace */}
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <aside className="rounded-sm border border-border bg-card overflow-hidden">
          <div className="border-b border-border px-4 py-2.5 text-xs font-semibold uppercase tracking-wider">
            Campagnes ({campaigns.length})
          </div>
          {loading && campaigns.length === 0 ? (
            <p className="p-6 text-xs text-muted-foreground">Chargement…</p>
          ) : campaigns.length === 0 ? (
            <p className="p-6 text-xs text-muted-foreground">Aucune campagne créée.</p>
          ) : (
            <ul className="divide-y divide-border">
              {campaigns.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full px-4 py-3 text-left transition-colors hover:bg-muted/30 ${
                      selectedId === c.id ? "bg-muted/50" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium">{c.name}</span>
                      <span className="rounded-sm border border-border px-2 py-0.5 text-[11px]">
                        {CAMPAIGN_STATUS_LABEL[c.status] ?? c.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {c.stats.enrolled} inscrits
                      {c.stats.excluded > 0 ? ` (+${c.stats.excluded} exclus)` : ""} ·{" "}
                      {c.stats.sent} envoyés · {c.stats.replied} rép. · {c.stats.utmVisits} visites
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <div>
          {selectedId ? (
            <CampaignWorkspace
              key={selectedId}
              campaignId={selectedId}
              onChanged={() => void load()}
              onError={handleWorkspaceError}
            />
          ) : (
            <div className="rounded-sm border border-dashed border-border p-10 text-center text-xs text-muted-foreground">
              Créez ou sélectionnez une campagne pour éditer sa séquence, prévisualiser les emails
              et suivre les résultats.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Campaign Workspace ─────────────────────────────────────────────────────

function CampaignWorkspace({
  campaignId,
  onChanged,
  onError,
}: {
  campaignId: string;
  onChanged: () => void;
  onError: (message: string) => void;
}) {
  const [detail, setDetail] = React.useState<CampaignDetail | null>(null);
  const [prospects, setProspects] = React.useState<ProspectRow[]>([]);
  const [prospectFilter, setProspectFilter] = React.useState("");
  const [subTab, setSubTab] = React.useState<
    "sequence" | "enroll" | "approvals" | "stats" | "settings"
  >("sequence");
  const [selectedProspectIds, setSelectedProspectIds] = React.useState<string[]>([]);
  const [previewData, setPreviewData] = React.useState<Awaited<
    ReturnType<typeof previewCampaignEnroll>
  > | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const [d, p] = await Promise.all([
        getAdminCampaignDetail({ data: { id: campaignId } }),
        listAdminProspects({ data: { limit: 200 } }),
      ]);
      setDetail(d);
      setProspects(p.items);
    } catch (err) {
      onError(errorMessage(err, "Chargement de la campagne impossible."));
    }
  }, [campaignId, onError]);

  React.useEffect(() => {
    void load();
  }, [load]);

  /** Lance une action, affiche l'erreur serveur telle quelle (garde-fous d'activation, etc.). */
  const run = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await action();
    } catch (err) {
      onError(errorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  if (!detail) {
    return (
      <div className="rounded-sm border border-border bg-card p-8 text-xs text-muted-foreground">
        Chargement…
      </div>
    );
  }

  const { campaign, steps, enrollments, sends, accounts, attribution } = detail;
  const pendingApproval = sends.filter((s) => s.status === "pending_approval");
  const sentCount = sends.filter((s) => s.status === "sent" || s.status === "bounced").length;
  const excludedEnrollments = enrollments.filter((e) => e.status === "excluded");
  const activeEnrollmentCount = enrollments.length - excludedEnrollments.length;
  const excludedByReason = new Map<string, number>();
  for (const e of excludedEnrollments) {
    const key = e.exclude_reason || "Exclu";
    excludedByReason.set(key, (excludedByReason.get(key) ?? 0) + 1);
  }
  const scheduledCount = sends.filter(
    (s) => s.status === "scheduled" && s.step_type === "email",
  ).length;
  const repliedCount = enrollments.filter((e) => e.status === "replied").length;
  const bouncedCount = enrollments.filter((e) => e.status === "bounced").length;
  const needle = prospectFilter.trim().toLowerCase();
  const visibleProspects = needle
    ? prospects.filter((p) =>
        `${p.first_name} ${p.last_name} ${p.company} ${p.email}`.toLowerCase().includes(needle),
      )
    : prospects;

  return (
    <div className="rounded-sm border border-border bg-card p-5 space-y-5">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-light">{campaign.name}</h2>
            <span className="rounded-sm border border-border px-2.5 py-0.5 text-xs font-medium">
              {CAMPAIGN_STATUS_LABEL[campaign.status] ?? campaign.status}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            UTM : <code>utm_campaign={campaign.utm_campaign}</code> · {activeEnrollmentCount}{" "}
            inscrit(s)
            {excludedEnrollments.length > 0 ? ` · ${excludedEnrollments.length} exclu(s)` : ""} ·{" "}
            {sentCount} envoyé(s) · {scheduledCount} planifié(s)
          </p>
        </div>

        <div className="flex gap-2">
          {campaign.status !== "active" ? (
            <Button
              type="button"
              variant="volka"
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await setAdminCampaignStatus({
                    data: { campaignId: campaign.id, status: "active" },
                  });
                  setMsg(
                    campaign.require_approval
                      ? "Campagne activée. Les envois partent après votre approbation (onglet Approbation)."
                      : "Campagne activée.",
                  );
                  await load();
                  onChanged();
                }, "Activation impossible.")
              }
            >
              <Play className="size-3.5 mr-1" /> Activer
            </Button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await setAdminCampaignStatus({
                    data: { campaignId: campaign.id, status: "paused" },
                  });
                  await load();
                  onChanged();
                }, "Mise en pause impossible.")
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-border px-3 text-xs font-medium hover:border-gold"
            >
              <Pause className="size-3.5" /> Mettre en pause
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div className="rounded border border-gold/30 bg-gold/10 px-3 py-2 text-xs">{msg}</div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: "sequence", label: `Séquence (${steps.length})` },
            { id: "enroll", label: "Inscriptions & Aperçu" },
            { id: "approvals", label: `Approbation (${pendingApproval.length})` },
            { id: "stats", label: "Statistiques & UTM" },
            { id: "settings", label: "Paramètres" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`h-9 rounded-sm px-3 text-xs font-medium ${
              subTab === t.id
                ? "bg-primary text-primary-foreground"
                : "border border-border text-muted-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === "sequence" && (
        <SequenceEditor
          campaignId={campaign.id}
          initialSteps={steps}
          onError={onError}
          onSaved={async () => {
            setMsg("Séquence enregistrée.");
            await load();
            onChanged();
          }}
        />
      )}

      {subTab === "enroll" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Sélectionnez des prospects pour vérifier les exclusions légales et prévisualiser
              l'email exact avant inscription.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSelectedProspectIds(visibleProspects.map((p) => p.id))}
                className="h-8 rounded-sm border border-border px-2.5 text-xs"
              >
                Tout sélectionner ({visibleProspects.length})
              </button>
              <Button
                type="button"
                variant="volka"
                size="sm"
                disabled={busy || selectedProspectIds.length === 0}
                onClick={() =>
                  void run(async () => {
                    const res = await previewCampaignEnroll({
                      data: { campaignId: campaign.id, prospectIds: selectedProspectIds },
                    });
                    setPreviewData(res);
                  }, "Vérification impossible.")
                }
              >
                <Eye className="size-3.5 mr-1" /> Vérifier et prévisualiser (
                {selectedProspectIds.length})
              </Button>
            </div>
          </div>

          <input
            type="search"
            value={prospectFilter}
            onChange={(e) => setProspectFilter(e.target.value)}
            placeholder="Filtrer par nom, société ou email"
            className="h-9 w-full rounded-sm border border-border bg-background px-3 text-xs"
          />

          {excludedByReason.size > 0 && (
            <div className="rounded-sm border border-terracotta/30 bg-terracotta/5 p-3 text-xs space-y-1">
              <p className="font-medium">
                {excludedEnrollments.length} prospect(s) exclu(s) de cette campagne :
              </p>
              <ul className="list-disc pl-4 text-muted-foreground">
                {[...excludedByReason.entries()]
                  .sort((a, b) => b[1] - a[1])
                  .map(([reason, count]) => (
                    <li key={reason}>
                      {count} × {reason}
                    </li>
                  ))}
              </ul>
              <p className="text-muted-foreground">
                Corrigez la fiche du prospect (pays, statut) puis inscrivez-le à nouveau.
              </p>
            </div>
          )}

          <div className="max-h-56 overflow-y-auto rounded-sm border border-border divide-y divide-border">
            {visibleProspects.length === 0 && (
              <p className="p-4 text-center text-xs text-muted-foreground">
                Aucun prospect ne correspond.
              </p>
            )}
            {visibleProspects.map((p) => {
              const checked = selectedProspectIds.includes(p.id);
              return (
                <label
                  key={p.id}
                  className="flex items-center gap-3 px-3 py-2 text-xs cursor-pointer hover:bg-muted/30"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setSelectedProspectIds((prev) =>
                        e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                      )
                    }
                    className="size-4 accent-gold"
                  />
                  <span className="font-medium">
                    {`${p.first_name} ${p.last_name}`.trim() || p.email}
                  </span>
                  <span className="text-muted-foreground">{p.company}</span>
                  <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                    {p.email} · {p.country}
                  </span>
                </label>
              );
            })}
          </div>

          {previewData && (
            <div className="space-y-4 rounded-sm border border-gold/40 bg-muted/20 p-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-gold" /> Liste de contrôle avant lancement
                </p>
                <ul className="grid gap-1.5 sm:grid-cols-2 text-xs">
                  {previewData.checklist.map((c) => (
                    <li key={c.key} className="flex items-center gap-2">
                      <CheckCircle2
                        className={`size-3.5 shrink-0 ${c.ok ? "text-emerald-600" : "text-terracotta"}`}
                      />
                      <span>{c.label}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2 border-t border-border pt-3">
                {previewData.previews.map((pr) => (
                  <div
                    key={pr.prospectId}
                    className="rounded-sm border border-border bg-card p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">
                        {pr.name} ({pr.email}) · {pr.country}
                      </span>
                      {pr.eligible ? (
                        <span className="text-emerald-600 font-medium">
                          Éligible · depuis {pr.assignedAccountEmail}
                        </span>
                      ) : (
                        <span className="text-destructive">{pr.excludeReason}</span>
                      )}
                    </div>
                    {pr.eligible && pr.previewSubject && (
                      <details className="text-[11px] text-muted-foreground">
                        <summary className="cursor-pointer text-foreground">
                          Aperçu : {pr.previewSubject}
                        </summary>
                        <pre className="mt-2 whitespace-pre-wrap rounded bg-muted/40 p-2 text-foreground">
                          {pr.previewBody}
                        </pre>
                      </details>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="volka"
                  size="sm"
                  disabled={busy || previewData.previews.every((p) => !p.eligible)}
                  onClick={() =>
                    void run(async () => {
                      const res = await enrollCampaignProspects({
                        data: { campaignId: campaign.id, prospectIds: selectedProspectIds },
                      });
                      const reasons = res.excludedReasons
                        .slice(0, 4)
                        .map((r) => `${r.count} × ${r.reason}`)
                        .join(" ; ");
                      setMsg(
                        `${res.enrolledCount} inscrit(s), ${res.excludedCount} exclu(s)${
                          reasons ? ` (${reasons})` : ""
                        }.${
                          res.enrolledCount > 0 && campaign.require_approval
                            ? " Étape suivante : onglet Approbation."
                            : ""
                        }`,
                      );
                      setPreviewData(null);
                      setSelectedProspectIds([]);
                      await load();
                      onChanged();
                    }, "Inscription impossible.")
                  }
                >
                  Inscrire dans la campagne
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === "approvals" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Validation manuelle en un clic avant l'envoi effectif du lot. Approuver ne fait que
              planifier : l'envoi se fait ensuite au rythme réglé, uniquement si la campagne est
              active.
            </p>
            {pendingApproval.length > 0 && (
              <Button
                type="button"
                variant="volka"
                size="sm"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const times = pendingApproval.map((s) => new Date(s.scheduled_at).getTime());
                    const first = new Date(Math.min(...times));
                    const last = new Date(Math.max(...times));
                    const fmt = (d: Date) =>
                      d.toLocaleString("fr-FR", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      });
                    const res = await approveOutreachBatch({ data: { campaignId: campaign.id } });
                    setMsg(
                      `${res.approvedCount} envoi(s) approuvé(s) et placé(s) en file. ` +
                        `Premier envoi dès ${fmt(first)}, dernier vers ${fmt(last)} : un envoi toutes les ${campaign.min_gap_minutes} min par boîte, ` +
                        `dans la fenêtre ${campaign.send_window_start}–${campaign.send_window_end} (${campaign.timezone}), ` +
                        `dans la limite du jour de chaque boîte. ` +
                        (campaign.status === "active"
                          ? "Les envois partent seuls toutes les 5 min si le planificateur est configuré ; sinon utilisez « Exécuter la file »."
                          : "La campagne n'est pas encore active : cliquez sur « Activer »."),
                    );
                    await load();
                    onChanged();
                  }, "Approbation impossible.")
                }
              >
                <Check className="size-3.5 mr-1" /> Approuver les {pendingApproval.length} envois
              </Button>
            )}
          </div>
          {pendingApproval.length === 0 ? (
            <p className="rounded border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Aucun email en attente d'approbation.
            </p>
          ) : (
            <ul className="space-y-2 max-h-96 overflow-y-auto">
              {pendingApproval.map((s) => (
                <li key={s.id} className="rounded-sm border border-border p-3 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="font-medium">{s.prospect?.email ?? s.prospect_id}</span>
                    <span className="text-muted-foreground">
                      Prévu : {new Date(s.scheduled_at).toLocaleString("fr-FR")}
                    </span>
                  </div>
                  <p className="font-medium text-foreground">Objet : {s.rendered_subject}</p>
                  <pre className="whitespace-pre-wrap rounded bg-muted/40 p-2 text-[11px]">
                    {s.rendered_body}
                  </pre>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {subTab === "stats" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <StatTile label="Envoyés" value={sentCount} />
            <StatTile
              label="Réponses"
              value={`${repliedCount} (${sentCount > 0 ? Math.round((repliedCount / sentCount) * 100) : 0}%)`}
            />
            <StatTile label="Rebonds" value={bouncedCount} />
            <StatTile label="Visites UTM" value={attribution.uniqueVisitors} />
            <StatTile label="Briefs reçus" value={attribution.briefs.length} />
          </div>

          <div className="rounded-sm border border-border p-4 space-y-2">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
              <BarChart3 className="size-4 text-gold" /> Briefs & Conversions attribués
            </h3>
            {attribution.briefs.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Aucun brief reçu avec <code>utm_campaign={campaign.utm_campaign}</code> ou provenant
                d'un prospect inscrit.
              </p>
            ) : (
              <ul className="divide-y divide-border text-xs">
                {attribution.briefs.map((b) => (
                  <li key={b.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-medium">{b.name}</span>
                      {b.company && <span className="text-muted-foreground"> · {b.company}</span>}
                      <span className="ml-2 text-muted-foreground">({b.email})</span>
                    </div>
                    <Link
                      to="/admin/inquiries/$id"
                      params={{ id: b.id }}
                      className="inline-flex items-center gap-1 text-gold-ink hover:underline"
                    >
                      Ouvrir le brief <ArrowUpRight className="size-3.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {subTab === "settings" && (
        <CampaignSettingsForm
          campaign={campaign}
          accounts={accounts}
          onError={onError}
          onSaved={async () => {
            setMsg("Paramètres mis à jour.");
            await load();
            onChanged();
          }}
        />
      )}
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-sm border border-border bg-muted/20 p-3">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-medium">{value}</p>
    </div>
  );
}

function SequenceEditor({
  campaignId,
  initialSteps,
  onSaved,
  onError,
}: {
  campaignId: string;
  initialSteps: CampaignDetail["steps"];
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [templates, setTemplates] = React.useState<
    Awaited<ReturnType<typeof listAdminMailTemplates>>
  >([]);
  React.useEffect(() => {
    listAdminMailTemplates()
      .then((rows) => setTemplates(rows.filter((t) => t.category !== "reply")))
      .catch(() => setTemplates([]));
  }, []);

  const [steps, setSteps] = React.useState(
    initialSteps.map((s) => ({
      id: s.id,
      position: s.position,
      delayDays: s.delay_days,
      stepType: s.step_type as "email" | "manual_whatsapp" | "manual_call",
      subject: s.subject,
      bodyText: s.body_text,
      bodyHtml: s.body_html,
    })),
  );
  const [saving, setSaving] = React.useState(false);

  return (
    <div className="space-y-4">
      {steps.map((st, idx) => (
        <div key={st.id ?? idx} className="rounded-sm border border-border p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Étape {idx + 1}</span>
            <div className="flex items-center gap-2">
              <select
                value={st.stepType}
                onChange={(e) =>
                  setSteps((prev) =>
                    prev.map((x, i) =>
                      i === idx
                        ? {
                            ...x,
                            stepType: e.target.value as "email" | "manual_whatsapp" | "manual_call",
                          }
                        : x,
                    ),
                  )
                }
                className="h-8 rounded-sm border border-border bg-background px-2 text-xs"
              >
                <option value="email">Email automatique</option>
                <option value="manual_whatsapp">Tâche manuelle WhatsApp</option>
                <option value="manual_call">Tâche manuelle Appel</option>
              </select>
              <label className="text-xs text-muted-foreground flex items-center gap-1">
                Délai (j) :
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={st.delayDays}
                  onChange={(e) =>
                    setSteps((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, delayDays: Number(e.target.value) || 0 } : x,
                      ),
                    )
                  }
                  className="h-8 w-16 rounded-sm border border-border bg-background px-2 text-xs"
                />
              </label>
              {steps.length > 1 && (
                <button
                  type="button"
                  aria-label={`Supprimer l'étape ${idx + 1}`}
                  onClick={() => {
                    if (!window.confirm(`Supprimer l'étape ${idx + 1} ?`)) return;
                    setSteps((prev) => prev.filter((_, i) => i !== idx));
                  }}
                  className="text-destructive"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          {st.stepType === "email" && templates.length > 0 && (
            <select
              value=""
              onChange={(e) => {
                const tpl = templates.find((t) => t.id === e.target.value);
                if (!tpl) return;
                setSteps((prev) =>
                  prev.map((x, i) =>
                    i === idx
                      ? {
                          ...x,
                          subject: tpl.subject,
                          bodyText: tpl.text_body,
                          bodyHtml: tpl.html_body,
                        }
                      : x,
                  ),
                );
              }}
              className="h-8 w-full rounded-sm border border-border bg-background px-2 text-xs sm:w-auto"
              aria-label="Partir d'un modèle"
            >
              <option value="">Partir d'un modèle…</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}

          {st.stepType === "email" && (
            <input
              type="text"
              value={st.subject}
              onChange={(e) =>
                setSteps((prev) =>
                  prev.map((x, i) => (i === idx ? { ...x, subject: e.target.value } : x)),
                )
              }
              placeholder="Objet de l'email"
              className="h-9 w-full rounded-sm border border-border bg-background px-3 text-xs"
            />
          )}

          <textarea
            rows={4}
            value={st.bodyText}
            onChange={(e) =>
              setSteps((prev) =>
                prev.map((x, i) => (i === idx ? { ...x, bodyText: e.target.value } : x)),
              )
            }
            placeholder="Message texte simple. Variables : {{prénom}}, {{société}}, {{première_phrase}}, {{lien_site}}, {{signature}}"
            className="w-full rounded-sm border border-border bg-background p-3 font-mono text-xs"
          />
        </div>
      ))}

      <div className="flex flex-wrap justify-between gap-2">
        <button
          type="button"
          onClick={() =>
            setSteps((prev) => [
              ...prev,
              {
                id: "",
                position: prev.length + 1,
                delayDays: 4,
                stepType: "email",
                subject: "Relance {{société}}",
                bodyText:
                  "Bonjour {{prénom}},\n\nAvez-vous eu l'occasion de lire mon précédent message ?\n\n{{signature}}",
                bodyHtml: "",
              },
            ])
          }
          className="inline-flex h-9 items-center gap-1 rounded-sm border border-border px-3 text-xs hover:border-gold"
        >
          <Plus className="size-3.5" /> Ajouter une étape
        </button>

        <Button
          type="button"
          variant="volka"
          size="sm"
          disabled={saving}
          onClick={async () => {
            const emptyEmail = steps.findIndex(
              (s) => s.stepType === "email" && (!s.subject.trim() || !s.bodyText.trim()),
            );
            if (emptyEmail >= 0) {
              onError(`L'étape ${emptyEmail + 1} doit avoir un objet et un message.`);
              return;
            }
            setSaving(true);
            try {
              await saveAdminCampaignSteps({
                data: {
                  campaignId,
                  steps: steps.map((s, i) => ({
                    ...(s.id ? { id: s.id } : {}),
                    position: i + 1,
                    delayDays: s.delayDays,
                    stepType: s.stepType,
                    subject: s.subject,
                    bodyText: s.bodyText,
                    bodyHtml: s.bodyHtml,
                  })),
                },
              });
              onSaved();
            } catch (err) {
              onError(errorMessage(err, "Enregistrement de la séquence impossible."));
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? (
            <Loader2 className="size-3.5 animate-spin mr-1" />
          ) : (
            <Check className="size-3.5 mr-1" />
          )}
          Enregistrer la séquence
        </Button>
      </div>
    </div>
  );
}

function CampaignSettingsForm({
  campaign,
  accounts,
  onSaved,
  onError,
}: {
  campaign: CampaignDetail["campaign"];
  accounts: MailAccountSummary[];
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [name, setName] = React.useState(campaign.name);
  const [utmCampaign, setUtmCampaign] = React.useState(campaign.utm_campaign);
  const [accountIds, setAccountIds] = React.useState<string[]>(campaign.account_ids);
  const [dailyCap, setDailyCap] = React.useState(campaign.daily_cap);
  const [windowStart, setWindowStart] = React.useState(campaign.send_window_start);
  const [windowEnd, setWindowEnd] = React.useState(campaign.send_window_end);
  const [minGap, setMinGap] = React.useState(campaign.min_gap_minutes);
  const [requireApproval, setRequireApproval] = React.useState(campaign.require_approval);
  const [postalAddress, setPostalAddress] = React.useState(campaign.postal_address);
  const [saving, setSaving] = React.useState(false);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (accountIds.length === 0) {
          onError("Choisissez au moins une boîte d'envoi.");
          return;
        }
        setSaving(true);
        try {
          await saveAdminCampaign({
            data: {
              id: campaign.id,
              name,
              utmCampaign,
              accountIds,
              dailyCap,
              sendDays: campaign.send_days,
              sendWindowStart: windowStart,
              sendWindowEnd: windowEnd,
              timezone: campaign.timezone,
              minGapMinutes: minGap,
              requireApproval,
              includeUnsubscribe: true,
              postalAddress,
            },
          });
          onSaved();
        } catch (err) {
          onError(errorMessage(err, "Enregistrement impossible."));
        } finally {
          setSaving(false);
        }
      }}
      className="space-y-4"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="text-[11px] text-muted-foreground">Nom</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-3 text-xs"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">Tag utm_campaign</label>
          <input
            type="text"
            value={utmCampaign}
            onChange={(e) => setUtmCampaign(e.target.value)}
            className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-3 font-mono text-xs"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">Plafond quotidien campagne</label>
          <input
            type="number"
            min={1}
            max={500}
            value={dailyCap}
            onChange={(e) => setDailyCap(Number(e.target.value) || 30)}
            className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-3 text-xs"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">
            Pause minimale entre envois (min)
          </label>
          <input
            type="number"
            min={1}
            max={120}
            value={minGap}
            onChange={(e) => setMinGap(Number(e.target.value) || 4)}
            className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-3 text-xs"
          />
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">
            Fenêtre d'envoi ({campaign.timezone})
          </label>
          <div className="mt-1 flex gap-2">
            <input
              type="time"
              value={windowStart}
              onChange={(e) => setWindowStart(e.target.value)}
              className="h-9 flex-1 rounded-sm border border-border bg-background px-2 text-xs"
            />
            <input
              type="time"
              value={windowEnd}
              onChange={(e) => setWindowEnd(e.target.value)}
              className="h-9 flex-1 rounded-sm border border-border bg-background px-2 text-xs"
            />
          </div>
        </div>
        <div>
          <label className="text-[11px] text-muted-foreground">
            Adresse postale du pied d'email (obligatoire, à remplacer par votre vraie adresse)
          </label>
          <textarea
            rows={2}
            value={postalAddress}
            onChange={(e) => setPostalAddress(e.target.value)}
            className="mt-1 w-full rounded-sm border border-border bg-background px-3 py-2 text-xs"
          />
        </div>
      </div>

      <div>
        <p className="text-[11px] text-muted-foreground mb-1.5">Boîtes d'envoi autorisées</p>
        <div className="flex flex-wrap gap-3">
          {accounts.map((a) => (
            <label key={a.id} className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={accountIds.includes(a.id)}
                onChange={(e) =>
                  setAccountIds((prev) =>
                    e.target.checked ? [...prev, a.id] : prev.filter((id) => id !== a.id),
                  )
                }
                className="size-4 accent-gold"
              />
              {a.email}
            </label>
          ))}
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs cursor-pointer">
        <input
          type="checkbox"
          checked={requireApproval}
          onChange={(e) => setRequireApproval(e.target.checked)}
          className="size-4 accent-gold"
        />
        Exiger mon approbation avant l'envoi de chaque lot (imposé pour vos 3 premières campagnes)
      </label>

      <Button type="submit" variant="volka" size="sm" disabled={saving}>
        {saving ? (
          <Loader2 className="size-3.5 animate-spin mr-1" />
        ) : (
          <Check className="size-3.5 mr-1" />
        )}
        Enregistrer les paramètres
      </Button>
    </form>
  );
}
