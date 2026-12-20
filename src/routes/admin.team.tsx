import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Copy, KeyRound, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAdminAuth } from "@/lib/admin/admin-auth-context";
import {
  ADMIN_PERMISSIONS,
  ADMIN_ROLES,
  PERMISSION_META,
  ROLE_META,
  ROLE_PERMISSIONS,
  type AdminRole,
} from "@/lib/admin/permissions";
import {
  addAdminTeamMember,
  changeAdminTeamRole,
  listAdminTeam,
  listAdminTeamActivity,
  removeAdminTeamMember,
  resetAdminTeamPassword,
  setAdminTeamMemberActive,
} from "@/lib/admin/team.functions";

export const Route = createFileRoute("/admin/team")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Équipe — Volka Admin" },
    ],
  }),
  component: AdminTeamPage,
});

type Member = Awaited<ReturnType<typeof listAdminTeam>>[number];
type Activity = Awaited<ReturnType<typeof listAdminTeamActivity>>[number];

const ACTION_LABELS: Record<string, string> = {
  "team.member_added": "a ajouté un membre",
  "team.role_changed": "a changé un rôle",
  "team.member_activated": "a réactivé un membre",
  "team.member_deactivated": "a désactivé un membre",
  "team.member_removed": "a retiré un membre",
  "team.password_reset": "a réinitialisé un mot de passe",
  "team.name_changed": "a renommé un membre",
};

function errorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/^Forbidden:\s*/, "");
}

function formatDate(value: string | null): string {
  if (!value) return "Jamais";
  try {
    return new Date(value).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
  } catch {
    return value;
  }
}

function AdminTeamPage() {
  const { user } = useAdminAuth();
  const [members, setMembers] = React.useState<Member[]>([]);
  const [activity, setActivity] = React.useState<Activity[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [secret, setSecret] = React.useState<{ email: string; password: string } | null>(null);
  const [copied, setCopied] = React.useState(false);

  const [email, setEmail] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [role, setRole] = React.useState<AdminRole>("editor");
  const [adding, setAdding] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const [team, log] = await Promise.all([listAdminTeam(), listAdminTeamActivity()]);
      setMembers(team);
      setActivity(log);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const run = async (userId: string, task: () => Promise<void>, success: string) => {
    setBusyId(userId);
    setError(null);
    setNotice(null);
    try {
      await task();
      setNotice(success);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const showSecret = (targetEmail: string, password: string) => {
    setSecret({ email: targetEmail, password });
    setCopied(false);
  };

  const onAdd = async (event: React.FormEvent) => {
    event.preventDefault();
    setAdding(true);
    setError(null);
    setNotice(null);
    try {
      const res = await addAdminTeamMember({
        data: { email, role, displayName: displayName || undefined },
      });
      const address = email.trim().toLowerCase();
      if (res.emailSent) {
        setNotice(
          res.existingAccount
            ? `Ce compte existait déjà : le rôle a été attribué et un email prévient ${address}. Son mot de passe n'a pas changé.`
            : `Membre ajouté. Un email d'invitation avec un lien pour choisir son mot de passe a été envoyé à ${address}.`,
        );
      } else if (res.temporaryPassword) {
        showSecret(address, res.temporaryPassword);
        setNotice(
          "Membre ajouté, mais l'email d'invitation n'a pas pu partir. Transmettez-lui le mot de passe temporaire ci-dessous.",
        );
      } else {
        setNotice(
          "Ce compte existait déjà : le rôle a été attribué, mais l'email n'a pas pu partir. Prévenez la personne directement.",
        );
      }
      setEmail("");
      setDisplayName("");
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const copySecret = async () => {
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret.password);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-4 sm:p-8">
      <header>
        <h1 className="font-display text-3xl text-foreground">Équipe</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Chaque personne a son propre compte et un rôle qui décide de ce qu'elle voit et peut
          faire. Les droits sont vérifiés côté serveur, pas seulement dans le menu.
        </p>
      </header>

      {error && (
        <p role="alert" className="border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="border border-border bg-muted p-3 text-sm text-foreground">
          {notice}
        </p>
      )}

      {secret && (
        <section className="border border-gold bg-card p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-foreground">Mot de passe temporaire</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pour {secret.email}. Il ne sera plus affiché : copiez-le maintenant et envoyez-le par un
            canal privé. La personne pourra le changer dans « Mon compte ».
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="break-all bg-muted px-3 py-2 text-sm text-foreground">{secret.password}</code>
            <Button type="button" variant="outline" onClick={copySecret}>
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              {copied ? "Copié" : "Copier"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setSecret(null)}>
              Masquer
            </Button>
          </div>
        </section>
      )}

      <section className="border border-border bg-card p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
          <UserPlus className="size-4" /> Ajouter un membre
        </h2>
        <form onSubmit={onAdd} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-foreground">Adresse email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-11 w-full rounded-sm border border-border bg-background px-3 text-foreground"
              autoComplete="off"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-foreground">Nom affiché (facultatif)</span>
            <input
              type="text"
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="min-h-11 w-full rounded-sm border border-border bg-background px-3 text-foreground"
            />
          </label>
          <label className="block text-sm sm:col-span-2">
            <span className="mb-1 block font-medium text-foreground">Rôle</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as AdminRole)}
              className="min-h-11 w-full rounded-sm border border-border bg-background px-3 text-foreground"
            >
              {ADMIN_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_META[r].label}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-muted-foreground">{ROLE_META[role].description}</span>
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={adding}>
              {adding ? "Ajout en cours…" : "Ajouter à l'équipe"}
            </Button>
          </div>
        </form>
      </section>

      <section>
        <h2 className="text-base font-semibold text-foreground">Membres ({members.length})</h2>
        {loading ? (
          <p className="mt-3 text-sm text-muted-foreground">Chargement…</p>
        ) : (
          <ul className="mt-3 divide-y divide-border border border-border bg-card">
            {members.map((m) => {
              const isSelf = m.userId === user?.id;
              const busy = busyId === m.userId;
              return (
                <li key={m.userId} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {m.displayName ? `${m.displayName} · ` : ""}
                      {m.email ?? "Compte introuvable"}
                      {isSelf && <span className="ml-2 text-xs text-muted-foreground">(vous)</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {m.active ? "Actif" : "Désactivé"} · dernière connexion : {formatDate(m.lastSignInAt)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`Rôle de ${m.email ?? "ce membre"}`}
                      value={m.role}
                      disabled={isSelf || busy}
                      onChange={(e) =>
                        run(
                          m.userId,
                          async () => {
                            await changeAdminTeamRole({
                              data: { userId: m.userId, role: e.target.value },
                            });
                          },
                          "Rôle mis à jour.",
                        )
                      }
                      className="min-h-11 rounded-sm border border-border bg-background px-3 text-sm text-foreground disabled:opacity-60"
                    >
                      {ADMIN_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_META[r].label}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSelf || busy}
                      onClick={() =>
                        run(
                          m.userId,
                          async () => {
                            await setAdminTeamMemberActive({
                              data: { userId: m.userId, active: !m.active },
                            });
                          },
                          m.active ? "Compte désactivé." : "Compte réactivé.",
                        )
                      }
                    >
                      {m.active ? "Désactiver" : "Réactiver"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSelf || busy}
                      onClick={() => {
                        if (!window.confirm(`Générer un nouveau mot de passe pour ${m.email ?? "ce membre"} ?`)) return;
                        void run(
                          m.userId,
                          async () => {
                            const res = await resetAdminTeamPassword({ data: { userId: m.userId } });
                            showSecret(m.email ?? "ce membre", res.temporaryPassword);
                          },
                          "Nouveau mot de passe généré.",
                        );
                      }}
                    >
                      <KeyRound className="size-4" /> Mot de passe
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSelf || busy}
                      onClick={() => {
                        if (
                          !window.confirm(
                            `Retirer ${m.email ?? "ce membre"} du back office ? Son compte de connexion n'est pas supprimé.`,
                          )
                        )
                          return;
                        void run(
                          m.userId,
                          async () => {
                            await removeAdminTeamMember({ data: { userId: m.userId } });
                          },
                          "Membre retiré de l'équipe.",
                        );
                      }}
                    >
                      <Trash2 className="size-4" /> Retirer
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-base font-semibold text-foreground">Ce que chaque rôle peut faire</h2>
        <div className="mt-3 overflow-x-auto border border-border bg-card">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">Droit</th>
                {ADMIN_ROLES.map((r) => (
                  <th key={r} className="p-3 text-center font-medium">
                    {ROLE_META[r].label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {ADMIN_PERMISSIONS.map((p) => (
                <tr key={p}>
                  <td className="p-3">
                    <span className="font-medium text-foreground">{PERMISSION_META[p].label}</span>
                    <span className="block text-xs text-muted-foreground">{PERMISSION_META[p].description}</span>
                  </td>
                  {ADMIN_ROLES.map((r) => (
                    <td key={r} className="p-3 text-center">
                      {ROLE_PERMISSIONS[r].includes(p) ? (
                        <Check className="mx-auto size-4 text-foreground" aria-label="Autorisé" />
                      ) : (
                        <span className="text-muted-foreground" aria-label="Non autorisé">
                          –
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-base font-semibold text-foreground">Activité récente</h2>
        {activity.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Aucune activité enregistrée.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border border border-border bg-card text-sm">
            {activity.map((a) => (
              <li key={a.id} className="flex flex-col gap-1 p-3 sm:flex-row sm:justify-between">
                <span className="text-foreground">
                  {a.actorEmail ?? "Système"} · {ACTION_LABELS[a.action] ?? `${a.action} (${a.entity})`}
                </span>
                <span className="text-xs text-muted-foreground">{formatDate(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
