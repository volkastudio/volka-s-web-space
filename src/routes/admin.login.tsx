import * as React from "react";
import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { z } from "zod";
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { adminSignIn } from "@/lib/admin/health.functions";
import { useAdminAuth } from "@/lib/admin/admin-auth-context";
import { AuthShell, authFieldClass } from "@/components/admin/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const searchSchema = z.object({
  redirect: z.string().optional(),
});

export const Route = createFileRoute("/admin/login")({
  validateSearch: (search) => searchSchema.parse(search),
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Connexion Studio — Volka Studio" },
    ],
  }),
  component: AdminLoginPage,
});

function AdminLoginPage() {
  const search = useSearch({ from: "/admin/login" });
  const navigate = useNavigate();
  const { user, isAdmin, refresh, error: authError } = useAdminAuth();

  const [mode, setMode] = React.useState<"signin" | "forgot">("signin");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [resetSent, setResetSent] = React.useState(false);

  // If already authenticated and admin, redirect immediately
  React.useEffect(() => {
    if (user && isAdmin) {
      navigate({ to: search.redirect || "/admin", replace: true });
    }
  }, [user, isAdmin, navigate, search.redirect]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError("Veuillez saisir votre adresse email et votre mot de passe.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const result = await adminSignIn({
        data: {
          email: email.trim(),
          password,
        },
      });

      if (!result.ok) {
        setError(result.error);
        setLoading(false);
        return;
      }

      // Synchronize client-side Supabase session
      await supabase.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });

      await refresh();
      navigate({ to: search.redirect || "/admin", replace: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur de connexion. Veuillez réessayer.";
      setError(msg);
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError("Veuillez saisir votre adresse email.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/admin/reset-password`,
      });
      // Same answer whether or not the address has an account, so nobody can use this form to find
      // out who is on the team. Only a rate limit is worth telling.
      if (resetError && resetError.status === 429) {
        setError("Trop de demandes. Réessayez dans quelques minutes.");
      } else {
        setResetSent(true);
      }
    } catch {
      setResetSent(true);
    } finally {
      setLoading(false);
    }
  };

  const openForgot = () => {
    setMode("forgot");
    setError(null);
    setResetSent(false);
  };
  const backToSignIn = () => {
    setMode("signin");
    setError(null);
    setResetSent(false);
  };

  const message = error || (mode === "signin" ? authError : null);

  return (
    <AuthShell>
      <h1 className="font-display text-4xl font-medium leading-tight text-primary md:text-5xl">
        {mode === "signin" ? "Connexion" : "Mot de passe oublié"}
      </h1>
      <p className="mt-3 text-base leading-relaxed text-muted-foreground">
        {mode === "signin"
          ? "Connectez-vous avec votre compte d'équipe."
          : "Saisissez votre adresse email. Nous vous envoyons un lien pour choisir un nouveau mot de passe."}
      </p>

      {message && (
        <div
          role="alert"
          className="mt-8 flex items-start gap-3 rounded-sm border border-destructive/40 bg-destructive/10 p-4 text-sm leading-relaxed text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{message}</p>
        </div>
      )}

      {mode === "signin" ? (
        <form onSubmit={handleSubmit} className="mt-8 space-y-6">
          <div className="space-y-2">
            <Label htmlFor="admin-email" className="text-sm font-medium text-foreground">
              Adresse email
            </Label>
            <Input
              id="admin-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="prenom@volkastudio.com"
              required
              className={authFieldClass}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <Label htmlFor="admin-password" className="text-sm font-medium text-foreground">
                Mot de passe
              </Label>
              <button
                type="button"
                onClick={openForgot}
                className="inline-flex min-h-11 items-center text-sm font-medium text-gold-ink underline-offset-4 hover:underline"
              >
                Mot de passe oublié ?
              </button>
            </div>
            <div className="relative">
              <Input
                id="admin-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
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

          <Button
            type="submit"
            variant="volka"
            size="volka"
            disabled={loading}
            className="h-14 w-full rounded-sm text-base"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                Vérification…
              </span>
            ) : (
              <span className="flex items-center justify-center gap-2">
                <span>Se connecter</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </span>
            )}
          </Button>
        </form>
      ) : resetSent ? (
        <div className="mt-8 space-y-6">
          <div
            role="status"
            className="flex items-start gap-3 rounded-sm border border-border bg-card p-4 text-sm leading-relaxed text-foreground"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-gold-ink" aria-hidden="true" />
            <p>
              Si cette adresse correspond à un compte, un email vient de partir. Le lien est valable
              un temps limité. Pensez à regarder dans vos courriers indésirables.
            </p>
          </div>
          <button
            type="button"
            onClick={backToSignIn}
            className="inline-flex min-h-11 items-center text-sm font-medium text-gold-ink underline-offset-4 hover:underline"
          >
            Retour à la connexion
          </button>
        </div>
      ) : (
        <form onSubmit={handleReset} className="mt-8 space-y-6">
          <div className="space-y-2">
            <Label htmlFor="reset-email" className="text-sm font-medium text-foreground">
              Adresse email
            </Label>
            <Input
              id="reset-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="prenom@volkastudio.com"
              required
              className={authFieldClass}
            />
          </div>

          <Button
            type="submit"
            variant="volka"
            size="volka"
            disabled={loading}
            className="h-14 w-full rounded-sm text-base"
          >
            {loading ? "Envoi…" : "Envoyer le lien"}
          </Button>

          <button
            type="button"
            onClick={backToSignIn}
            className="inline-flex min-h-11 items-center text-sm font-medium text-gold-ink underline-offset-4 hover:underline"
          >
            Retour à la connexion
          </button>
        </form>
      )}
    </AuthShell>
  );
}
