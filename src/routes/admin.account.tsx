import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAdminAuth } from "@/lib/admin/admin-auth-context";
import {
  ADMIN_PERMISSIONS,
  PERMISSION_META,
  ROLE_META,
  ROLE_PERMISSIONS,
} from "@/lib/admin/permissions";

export const Route = createFileRoute("/admin/account")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Mon compte — Volka Admin" },
    ],
  }),
  component: AdminAccountPage,
});

function AdminAccountPage() {
  const { user, role } = useAdminAuth();
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setDone(false);
    if (password.length < 10) {
      setError("Le mot de passe doit contenir au moins 10 caractères.");
      return;
    }
    if (password !== confirm) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setSaving(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setPassword("");
      setConfirm("");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Changement impossible.");
    } finally {
      setSaving(false);
    }
  };

  const granted = role ? ADMIN_PERMISSIONS.filter((p) => ROLE_PERMISSIONS[role].includes(p)) : [];

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-4 sm:p-8">
      <header>
        <h1 className="font-display text-3xl text-foreground">Mon compte</h1>
        <p className="mt-2 text-sm text-muted-foreground">{user?.email}</p>
      </header>

      <section className="border border-border bg-card p-4 sm:p-5">
        <h2 className="text-base font-semibold text-foreground">
          Rôle : {role ? ROLE_META[role].label : "inconnu"}
        </h2>
        {role && <p className="mt-1 text-sm text-muted-foreground">{ROLE_META[role].description}</p>}
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {granted.map((p) => (
            <li key={p} className="flex items-start gap-2 text-sm text-foreground">
              <Check className="mt-0.5 size-4 shrink-0" />
              <span>
                {PERMISSION_META[p].label}
                <span className="block text-xs text-muted-foreground">{PERMISSION_META[p].description}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="border border-border bg-card p-4 sm:p-5">
        <h2 className="text-base font-semibold text-foreground">Changer mon mot de passe</h2>
        <form onSubmit={onSubmit} className="mt-4 grid gap-4 sm:max-w-md">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-foreground">Nouveau mot de passe</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              className="min-h-11 w-full rounded-sm border border-border bg-background px-3 text-foreground"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-foreground">Confirmer</span>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              className="min-h-11 w-full rounded-sm border border-border bg-background px-3 text-foreground"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {done && (
            <p role="status" className="text-sm text-foreground">
              Mot de passe mis à jour.
            </p>
          )}
          <div>
            <Button type="submit" disabled={saving}>
              {saving ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
