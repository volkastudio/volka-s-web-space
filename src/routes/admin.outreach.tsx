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
import { listAdminMailAccounts } from "@/lib/admin/mail.functions";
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
      if (!selectedId && camps[0]) setSelectedId(camps[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chargement impossible.");
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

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
          dailyCap: 30,
          sendDays: [1, 2, 3, 4, 5],
          sendWindowStart: "08:30",
          sendWindowEnd: "17:30",
          timezone: "Europe/Paris",
          minGapMinutes: 4,
          requireApproval: true,
          includeUnsubscribe: true,
          postalAddress: "Volka Studio — Cotonou, Bénin · hello@volkastudio.com",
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
      setFeedback(
        `File exécutée : ${res.sent} email(s) envoyé(s), ${res.skipped} ignoré(s), ${res.failed} échec(s)${
          res.buyerEmailsSent > 0 ? `, ${res.buyerEmailsSent} suivi(s) acheteur` : ""
        }.`,
      );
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
            manuelles WhatsApp et attribution UTM.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleRunQueue()}
            disabled={runningQueue}
            className="inline-flex h-10 items-center gap-2 rounded-sm border border-border bg-card px-4 text-xs font-medium uppercase tracking-[0.12em] hover:border-gold hover:text-gold disabled:opacity-50"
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
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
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
                      onClick={async () => {
                        await completeAdminManualTask({ data: { sendId: t.sendId } });
                        await load();
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-sm bg-primary px-3 text-xs font-medium text-primary-foreground"
                    >
                      <Check className="size-3.5" /> Marquer fait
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
                    <p className="text-[10px] uppercase text-muted-foreground">{m.status}</p>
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
                      <span className="rounded-full border border-border px-2 py-0.5 text-[10px] uppercase">
                        {c.status}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {c.stats.enrolled} inscrits · {c.stats.sent} envoyés · {c.stats.replied} rép.
                      · {c.stats.utmVisits} visites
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
}: {
  campaignId: string;
  onChanged: () => void;
}) {
  const [detail, setDetail] = React.useState<CampaignDetail | null>(null);
  const [prospects, setProspects] = React.useState<ProspectRow[]>([]);
  const [loading, setLoading] = React.useState(true);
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
    setLoading(true);
    try {
      const [d, p] = await Promise.all([
        getAdminCampaignDetail({ data: { id: campaignId } }),
        listAdminProspects({ data: { limit: 200 } }),
      ]);
      setDetail(d);
      setProspects(p.items);
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  if (loading || !detail) {
    return (
      <div className="rounded-sm border border-border bg-card p-8 text-xs text-muted-foreground">
        Chargement…
      </div>
    );
  }

  const { campaign, steps, enrollments, sends, accounts, attribution } = detail;
  const pendingApproval = sends.filter((s) => s.status === "pending_approval");
  const sentCount = sends.filter((s) => s.status === "sent" || s.status === "bounced").length;
  const repliedCount = enrollments.filter((e) => e.status === "replied").length;
  const bouncedCount = enrollments.filter((e) => e.status === "bounced").length;

  return (
    <div className="rounded-sm border border-border bg-card p-5 space-y-5">
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-light">{campaign.name}</h2>
            <span className="rounded-full border border-border px-2.5 py-0.5 text-[10px] font-semibold uppercase">
              {campaign.status}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            UTM : <code>utm_campaign={campaign.utm_campaign}</code> · {enrollments.length}{" "}
            inscrit(s) · {sentCount} envoyé(s)
          </p>
        </div>

        <div className="flex gap-2">
          {campaign.status !== "active" ? (
            <Button
              type="button"
              variant="volka"
              size="sm"
              onClick={async () => {
                await setAdminCampaignStatus({
                  data: { campaignId: campaign.id, status: "active" },
                });
                await load();
                onChanged();
              }}
            >
              <Play className="size-3.5 mr-1" /> Activer
            </Button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                await setAdminCampaignStatus({
                  data: { campaignId: campaign.id, status: "paused" },
                });
                await load();
                onChanged();
              }}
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
                onClick={() => setSelectedProspectIds(prospects.map((p) => p.id))}
                className="h-8 rounded-sm border border-border px-2.5 text-xs"
              >
                Tout sélectionner ({prospects.length})
              </button>
              <Button
                type="button"
                variant="volka"
                size="sm"
                disabled={busy || selectedProspectIds.length === 0}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await previewCampaignEnroll({
                      data: { campaignId: campaign.id, prospectIds: selectedProspectIds },
                    });
                    setPreviewData(res);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Eye className="size-3.5 mr-1" /> Vérifier & Prévisualiser (
                {selectedProspectIds.length})
              </Button>
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto rounded-sm border border-border divide-y divide-border">
            {prospects.map((p) => {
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
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const res = await enrollCampaignProspects({
                        data: { campaignId: campaign.id, prospectIds: selectedProspectIds },
                      });
                      setMsg(`${res.enrolledCount} inscrit(s), ${res.excludedCount} exclu(s).`);
                      setPreviewData(null);
                      setSelectedProspectIds([]);
                      await load();
                      onChanged();
                    } finally {
                      setBusy(false);
                    }
                  }}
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
              Validation manuelle en un clic avant l'envoi effectif du lot.
            </p>
            {pendingApproval.length > 0 && (
              <Button
                type="button"
                variant="volka"
                size="sm"
                onClick={async () => {
                  const res = await approveOutreachBatch({ data: { campaignId: campaign.id } });
                  setMsg(`${res.approvedCount} envoi(s) approuvé(s) et placé(s) en file.`);
                  await load();
                  onChanged();
                }}
              >
                <Check className="size-3.5 mr-1" /> Approuver tout le lot ({pendingApproval.length})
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
}: {
  campaignId: string;
  initialSteps: CampaignDetail["steps"];
  onSaved: () => void;
}) {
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
                  onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-destructive"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          </div>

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
            placeholder="Message texte simple… Variables : {{prénom}}, {{société}}, {{première_phrase}}, {{lien_site}}"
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
                  "Bonjour {{prénom}},\n\nAvez-vous eu l'occasion de lire mon précédent message ?\n\nVolka Studio",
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
}: {
  campaign: CampaignDetail["campaign"];
  accounts: MailAccountSummary[];
  onSaved: () => void;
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
            Identité & Adresse postale (pied d'email)
          </label>
          <input
            type="text"
            value={postalAddress}
            onChange={(e) => setPostalAddress(e.target.value)}
            className="mt-1 h-9 w-full rounded-sm border border-border bg-background px-3 text-xs"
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
        Exiger une approbation manuelle en 1 clic avant l'envoi de chaque lot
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
