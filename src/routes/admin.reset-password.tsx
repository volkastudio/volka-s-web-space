import * as React from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AuthShell, authFieldClass } from "@/components/admin/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/admin/reset-password")({
  validateSearch: z.object({ token_hash: z.string().optional() }),
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Nouveau mot de passe — Volka Studio" },
    ],
  }),
  component: AdminResetPasswordPage,
});

const MIN_LENGTH = 10;

/**
 * The page the "forgot password" email points to. The link carries a one-time token; the browser
 * exchanges it for a short session (verifyOtp), and this page lets the person choose a new
 * password with it.
 */
function AdminResetPasswordPage() {
  const navigate = useNavigate();
  const { token_hash: tokenHash } = Route.useSearch();
  const started = React.useRef(false);
  const [state, setState] = React.useState<"checking" | "ready" | "invalid">("checking");
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    // The token works once: never verify it twice (React runs effects twice in development).
    if (started.current) return;
    started.current = true;

    if (!tokenHash) {
      setState("invalid");
      return;
    }
    void supabase.auth
      .verifyOtp({ token_hash: tokenHash, type: "recovery" })
      .then(({ data, error: verifyError }) => {
        setState(!verifyError && data.session ? "ready" : "invalid");
      })
      .catch(() => setState("invalid"));
  }, [tokenHash]);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < MIN_LENGTH) {
      setError(`Le mot de passe doit contenir au moins ${MIN_LENGTH} caractères.`);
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
      navigate({ to: "/admin", replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Changement impossible. Réessayez.");
      setSaving(false);
    }
  };

  return (
    <AuthShell>
      <h1 className="font-display text-4xl font-medium leading-tight text-primary md:text-5xl">
        Nouveau mot de passe
      </h1>

      {state === "checking" && (
        <p className="mt-3 text-base text-muted-foreground" role="status">
          Vérification du lien…
        </p>
      )}

      {state === "invalid" && (
        <div className="mt-8 space-y-6">
          <div
            role="alert"
            className="flex items-start gap-3 rounded-sm border border-destructive/40 bg-destructive/10 p-4 text-sm leading-relaxed text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>Ce lien n'est plus valable : il a déjà servi ou il a expiré. Demandez-en un nouveau.</p>
          </div>
          <Button
            type="button"
            variant="volka"
            size="volka"
            className="h-14 w-full rounded-sm text-base"
            onClick={() => navigate({ to: "/admin/login", replace: true })}
          >
            Retour à la connexion
          </Button>
        </div>
      )}

      {state === "ready" && (
        <>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            Choisissez un mot de passe d'au moins {MIN_LENGTH} caractères.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-8 flex items-start gap-3 rounded-sm border border-destructive/40 bg-destructive/10 p-4 text-sm leading-relaxed text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{error}</p>
            </div>
          )}

          <form onSubmit={onSubmit} className="mt-8 space-y-6">
            <div className="space-y-2">
              <Label htmlFor="new-password" className="text-sm font-medium text-foreground">
                Nouveau mot de passe
              </Label>
              <div className="relative">
                <Input
                  id="new-password"
                  name="new-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className={`${authFieldClass} pr-14`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  aria-pressed={showPassword}
                  className="absolute right-1 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                >
                  {showPassword ? (
                    <EyeOff className="size-5" aria-hidden="true" />
                  ) : (
                    <Eye className="size-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm-password" className="text-sm font-medium text-foreground">
                Confirmer le mot de passe
              </Label>
              <Input
                id="confirm-password"
                name="confirm-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                className={authFieldClass}
              />
            </div>

            <Button
              type="submit"
              variant="volka"
              size="volka"
              disabled={saving}
              className="h-14 w-full rounded-sm text-base"
            >
              {saving ? "Enregistrement…" : "Enregistrer le mot de passe"}
            </Button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
