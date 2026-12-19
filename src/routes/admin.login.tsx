import * as React from "react";
import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { z } from "zod";
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { adminSignIn } from "@/lib/admin/health.functions";
import { useAdminAuth } from "@/lib/admin/admin-auth-context";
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

const fieldClass =
  "h-12 rounded-sm border-border bg-background text-base text-foreground placeholder:text-muted-foreground/70 focus-visible:border-gold-ink focus-visible:ring-gold/40";

function AdminLoginPage() {
  const search = useSearch({ from: "/admin/login" });
  const navigate = useNavigate();
  const { user, isAdmin, refresh, error: authError } = useAdminAuth();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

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

  const message = error || authError;

  return (
    <div className="grid min-h-svh bg-background text-foreground lg:grid-cols-2">
      {/* Brand panel: a picture on large screens (public/images/login-bg.webp), a slim dark header on phones. */}
      <aside className="relative isolate flex flex-col justify-between overflow-hidden bg-forest-black px-5 py-6 text-paper sm:px-8 lg:min-h-svh lg:px-14 lg:py-12">
        <img
          src="/images/login-bg.webp"
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 -z-10 hidden size-full object-cover lg:block"
        />
        {/* Darkens the picture where the logo and the title sit, so the text stays readable */}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 hidden bg-[linear-gradient(to_bottom,rgba(7,10,9,0.75)_0%,rgba(7,10,9,0)_22%,rgba(7,10,9,0)_48%,rgba(7,10,9,0.92)_100%)] lg:block"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <a href="/" aria-label="Volka" className="inline-flex min-h-11 items-center">
            <img
              src="/volka-wordmark-light-cropped.png"
              alt="Volka"
              className="h-6 w-auto lg:h-7"
              decoding="async"
            />
          </a>
          <a
            href="/"
            className="inline-flex min-h-11 items-center gap-2 text-sm text-paper/80 transition-colors hover:text-paper"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Retour au site
          </a>
        </div>

        <div className="relative z-10 hidden max-w-xl lg:block">
          <h2 className="font-display text-6xl font-light leading-[1.02] tracking-tight text-balance xl:text-7xl">
            Le back office de Volka.
          </h2>
        </div>
      </aside>

      {/* Form */}
      <main className="flex items-center justify-center px-5 py-12 sm:px-8 lg:py-16">
        <div className="w-full max-w-md">
          <h1 className="font-display text-4xl font-medium leading-tight text-primary md:text-5xl">
            Connexion
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            Connectez-vous avec votre compte d'équipe.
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
                className={fieldClass}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="admin-password" className="text-sm font-medium text-foreground">
                Mot de passe
              </Label>
              <div className="relative">
                <Input
                  id="admin-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className={`${fieldClass} pr-14`}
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

          <p className="mt-8 text-sm leading-relaxed text-muted-foreground">
            Mot de passe oublié ou accès à demander : contactez un propriétaire de l'équipe.
          </p>
        </div>
      </main>
    </div>
  );
}
