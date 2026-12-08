import * as React from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wifi,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  deleteAdminMailAccount,
  listAdminMailAccounts,
  saveAdminMailAccount,
  testAdminMailConnection,
  updateAdminMailPassword,
} from "@/lib/admin/mail.functions";
import type { MailAccountSummary } from "@/lib/admin/mail-accounts.server";

interface DraftAccount {
  id?: string;
  email: string;
  displayName: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  username: string;
  password: string;
  dailyLimit: number;
  warmupEnabled: boolean;
  isDefault: boolean;
}

const EMPTY_DRAFT: DraftAccount = {
  email: "",
  displayName: "Volka Studio",
  smtpHost: "smtp.hostinger.com",
  smtpPort: 465,
  smtpSecure: true,
  imapHost: "imap.hostinger.com",
  imapPort: 993,
  imapSecure: true,
  username: "",
  password: "",
  dailyLimit: 30,
  warmupEnabled: true,
  isDefault: false,
};

export function MailAccountsManager({ compact = false }: { compact?: boolean }) {
  const [accounts, setAccounts] = React.useState<MailAccountSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [editing, setEditing] = React.useState<DraftAccount | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [testingId, setTestingId] = React.useState<string | null>(null);
  const [pwAccountId, setPwAccountId] = React.useState<string | null>(null);
  const [pwDraft, setPwDraft] = React.useState("");
  const [pwSaving, setPwSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const rows = await listAdminMailAccounts();
      setAccounts(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impossible de charger les boîtes mail.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await saveAdminMailAccount({
        data: {
          ...(editing.id ? { id: editing.id } : {}),
          email: editing.email.trim(),
          displayName: editing.displayName.trim(),
          smtpHost: editing.smtpHost.trim(),
          smtpPort: Number(editing.smtpPort),
          smtpSecure: editing.smtpPort === 465 ? true : editing.smtpSecure,
          imapHost: editing.imapHost.trim(),
          imapPort: Number(editing.imapPort),
          imapSecure: true,
          username: (editing.username || editing.email).trim(),
          ...(editing.password.trim() ? { password: editing.password } : {}),
          dailyLimit: Number(editing.dailyLimit),
          warmupEnabled: editing.warmupEnabled,
          isDefault: editing.isDefault,
        },
      });
      setEditing(null);
      setFeedback("Boîte mail enregistrée (mot de passe chiffré AES-256-GCM).");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePassword = async (accountId: string) => {
    if (!pwDraft.trim()) return;
    setPwSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await updateAdminMailPassword({ data: { accountId, password: pwDraft } });
      setPwAccountId(null);
      setPwDraft("");
      setFeedback("Mot de passe mis à jour et chiffré en base.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Mise à jour du mot de passe impossible.");
    } finally {
      setPwSaving(false);
    }
  };

  const handleTest = async (accountId: string) => {
    setTestingId(accountId);
    setError(null);
    setFeedback(null);
    try {
      const res = await testAdminMailConnection({ data: { accountId } });
      if (res.ok) {
        setFeedback(`Connexion IMAP & SMTP réussie (${res.unseenCount} non lu(s)).`);
      } else {
        setError(res.error ?? "Le test de connexion a échoué.");
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Test impossible.");
    } finally {
      setTestingId(null);
    }
  };

  const handleToggleStatus = async (acc: MailAccountSummary) => {
    setError(null);
    try {
      await saveAdminMailAccount({
        data: {
          id: acc.id,
          email: acc.email,
          displayName: acc.displayName,
          smtpHost: acc.smtpHost,
          smtpPort: acc.smtpPort,
          smtpSecure: acc.smtpSecure,
          imapHost: acc.imapHost,
          imapPort: acc.imapPort,
          imapSecure: acc.imapSecure,
          username: acc.username,
          dailyLimit: acc.dailyLimit,
          warmupEnabled: acc.warmupEnabled,
          status: acc.status === "active" ? "paused" : "active",
          isDefault: acc.isDefault,
        },
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Changement de statut impossible.");
    }
  };

  const handleDelete = async (acc: MailAccountSummary) => {
    if (!window.confirm(`Supprimer la boîte ${acc.email} ?`)) return;
    setError(null);
    try {
      await deleteAdminMailAccount({ data: { accountId: acc.id } });
      setFeedback(`Boîte ${acc.email} supprimée.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suppression impossible.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground flex items-center gap-2">
            <Mail className="size-4 text-gold" />
            Boîtes mail & Identifiants SMTP / IMAP
          </h2>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Gérez vos adresses @volkastudio.com et leurs mots de passe chiffrés (AES-256-GCM). Les
            mots de passe ne sont jamais renvoyés au navigateur après enregistrement.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-border bg-card px-3 text-xs text-muted-foreground hover:border-gold hover:text-gold"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </button>
          <Button
            type="button"
            variant="volka"
            size="sm"
            onClick={() => setEditing({ ...EMPTY_DRAFT })}
          >
            <Plus className="size-3.5 mr-1" /> Ajouter une boîte
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-400"
        >
          <Check className="size-4 shrink-0" />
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

      {editing && (
        <form
          onSubmit={handleSaveAccount}
          className="rounded-lg border border-gold/40 bg-card p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider">
              {editing.id ? `Modifier ${editing.email}` : "Nouvelle boîte @volkastudio.com"}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Annuler
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-medium text-muted-foreground">
                Adresse email *
              </label>
              <input
                type="email"
                required
                value={editing.email}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                placeholder="durock@volkastudio.com"
                className="mt-1 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground">Nom affiché</label>
              <input
                type="text"
                value={editing.displayName}
                onChange={(e) => setEditing({ ...editing, displayName: e.target.value })}
                placeholder="Durock — Volka Studio"
                className="mt-1 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground">
                Identifiant SMTP/IMAP
              </label>
              <input
                type="text"
                value={editing.username}
                onChange={(e) => setEditing({ ...editing, username: e.target.value })}
                placeholder="Laisser vide = adresse email"
                className="mt-1 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground">
                {editing.id
                  ? "Nouveau mot de passe (laisser vide pour conserver)"
                  : "Mot de passe de la boîte *"}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={editing.password}
                onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                placeholder="••••••••••••"
                className="mt-1 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground">
                Hôte SMTP & Port
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  type="text"
                  required
                  value={editing.smtpHost}
                  onChange={(e) => setEditing({ ...editing, smtpHost: e.target.value })}
                  className="h-10 flex-1 rounded-sm border border-border bg-background px-3 text-sm font-mono"
                />
                <select
                  value={editing.smtpPort}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      smtpPort: Number(e.target.value),
                      smtpSecure: Number(e.target.value) === 465,
                    })
                  }
                  className="h-10 rounded-sm border border-border bg-background px-2 text-sm font-mono"
                >
                  <option value={465}>465</option>
                  <option value={587}>587</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground">
                Hôte IMAP & Port
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  type="text"
                  required
                  value={editing.imapHost}
                  onChange={(e) => setEditing({ ...editing, imapHost: e.target.value })}
                  className="h-10 flex-1 rounded-sm border border-border bg-background px-3 text-sm font-mono"
                />
                <input
                  type="number"
                  readOnly
                  value={993}
                  className="h-10 w-20 rounded-sm border border-border bg-muted px-2 text-center text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-medium text-muted-foreground">
                Plafond quotidien (prospection)
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={editing.dailyLimit}
                onChange={(e) =>
                  setEditing({ ...editing, dailyLimit: Number(e.target.value) || 30 })
                }
                className="mt-1 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm"
              />
            </div>
            <div className="flex flex-col justify-end gap-2 pb-1">
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.warmupEnabled}
                  onChange={(e) => setEditing({ ...editing, warmupEnabled: e.target.checked })}
                  className="size-4 accent-gold"
                />
                Montée en charge progressive (10 → 20 → plafond)
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.isDefault}
                  onChange={(e) => setEditing({ ...editing, isDefault: e.target.checked })}
                  className="size-4 accent-gold"
                />
                Boîte par défaut
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="submit" variant="volka" size="sm" disabled={saving}>
              {saving ? (
                <Loader2 className="size-3.5 mr-1.5 animate-spin" />
              ) : (
                <Check className="size-3.5 mr-1.5" />
              )}
              Enregistrer
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Chargement des comptes mail…
        </p>
      ) : accounts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
          Aucune boîte enregistrée. Cliquez sur « Ajouter une boîte » pour connecter votre première
          adresse @volkastudio.com.
        </div>
      ) : (
        <div className="space-y-3">
          {accounts.map((acc) => (
            <div key={acc.id} className="rounded-lg border border-border bg-card p-4 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{acc.email}</span>
                    {acc.isDefault && (
                      <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-gold-ink">
                        Par défaut
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        acc.status === "active"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : acc.status === "paused"
                            ? "bg-gold/20 text-gold-ink"
                            : "bg-destructive/15 text-destructive"
                      }`}
                    >
                      {acc.status === "active"
                        ? "Actif"
                        : acc.status === "paused"
                          ? "En pause"
                          : "Erreur"}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        acc.hasPassword
                          ? "bg-muted text-foreground"
                          : "bg-destructive/15 text-destructive"
                      }`}
                    >
                      <KeyRound className="size-3" />
                      {acc.hasPassword
                        ? acc.usesEnvFallback
                          ? "Mot de passe serveur (.env)"
                          : "Mot de passe chiffré"
                        : "Mot de passe manquant"}
                    </span>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    {acc.displayName} · SMTP {acc.smtpHost}:{acc.smtpPort} · IMAP {acc.imapHost}:
                    {acc.imapPort}
                    {!compact && ` · Plafond : ${acc.sentToday}/${acc.effectiveDailyLimit}/j`}
                  </p>

                  {acc.pauseReason && (
                    <p className="text-[11px] text-terracotta">{acc.pauseReason}</p>
                  )}
                  {acc.lastError && <p className="text-[11px] text-destructive">{acc.lastError}</p>}

                  {acc.dnsStatus && (
                    <div className="flex flex-wrap gap-2 pt-1 text-[10px]">
                      <DnsBadge label="SPF" ok={acc.dnsStatus.spf.ok} />
                      <DnsBadge
                        label="DKIM"
                        ok={acc.dnsStatus.dkim.ok}
                        detail={acc.dnsStatus.dkim.selector}
                      />
                      <DnsBadge label="DMARC" ok={acc.dnsStatus.dmarc.ok} />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setPwAccountId(pwAccountId === acc.id ? null : acc.id);
                      setPwDraft("");
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-border px-2.5 text-xs hover:border-gold hover:text-gold"
                  >
                    <KeyRound className="size-3.5" /> Mot de passe
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleTest(acc.id)}
                    disabled={testingId === acc.id}
                    className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-border px-2.5 text-xs hover:border-gold hover:text-gold disabled:opacity-50"
                  >
                    {testingId === acc.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Wifi className="size-3.5" />
                    )}
                    Tester
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleStatus(acc)}
                    title={acc.status === "active" ? "Mettre en pause" : "Réactiver"}
                    className="inline-flex h-9 items-center gap-1 rounded-sm border border-border px-2.5 text-xs hover:border-gold"
                  >
                    {acc.status === "active" ? (
                      <Pause className="size-3.5" />
                    ) : (
                      <Play className="size-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        id: acc.id,
                        email: acc.email,
                        displayName: acc.displayName,
                        smtpHost: acc.smtpHost,
                        smtpPort: acc.smtpPort,
                        smtpSecure: acc.smtpSecure,
                        imapHost: acc.imapHost,
                        imapPort: acc.imapPort,
                        imapSecure: acc.imapSecure,
                        username: acc.username,
                        password: "",
                        dailyLimit: acc.dailyLimit,
                        warmupEnabled: acc.warmupEnabled,
                        isDefault: acc.isDefault,
                      })
                    }
                    className="inline-flex h-9 items-center rounded-sm border border-border px-2.5 text-xs hover:border-gold"
                  >
                    Éditer
                  </button>
                  {accounts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(acc)}
                      aria-label={`Supprimer ${acc.email}`}
                      className="inline-flex h-9 items-center rounded-sm border border-border px-2.5 text-xs text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {pwAccountId === acc.id && (
                <div className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <ShieldCheck className="size-3.5 text-gold" />
                    Nouveau mot de passe pour {acc.email} :
                  </div>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={pwDraft}
                    onChange={(e) => setPwDraft(e.target.value)}
                    placeholder="Mot de passe Hostinger / Workspace"
                    className="h-9 flex-1 rounded-sm border border-border bg-background px-3 text-xs"
                  />
                  <Button
                    type="button"
                    variant="volka"
                    size="sm"
                    disabled={pwSaving || !pwDraft.trim()}
                    onClick={() => void handleUpdatePassword(acc.id)}
                  >
                    {pwSaving ? <Loader2 className="size-3.5 animate-spin" /> : "Enregistrer"}
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DnsBadge({ label, ok, detail }: { label: string; ok: boolean; detail?: string | null }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${
        ok
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
          : "border-border bg-muted text-muted-foreground"
      }`}
    >
      <CheckCircle2 className="size-2.5" />
      {label}
      {detail ? ` (${detail})` : ""}
    </span>
  );
}
