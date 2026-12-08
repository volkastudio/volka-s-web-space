import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, AlertCircle, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MailAccountsManager } from "@/components/admin/mail-accounts-manager";
import { getAdminSiteSettings, updateAdminSiteSettings } from "@/lib/admin/settings.functions";
import { isValidClarityId, resolveClarityId } from "@/lib/analytics/clarity";
import { resolveMetaPixelId } from "@/lib/analytics/meta-pixel";

export const Route = createFileRoute("/admin/integrations")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Suivi & Intégrations — Volka Admin" },
    ],
  }),
  component: AdminIntegrationsPage,
});

const SETTINGS_KEY = "tracking";

function AdminIntegrationsPage() {
  const [pixelId, setPixelId] = React.useState("");
  const [enabled, setEnabled] = React.useState(true);
  const [clarityId, setClarityId] = React.useState("");
  const [clarityEnabled, setClarityEnabled] = React.useState(true);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const remote = await getAdminSiteSettings({ data: { key: SETTINGS_KEY } });
        if (!mounted || !remote) return;
        setPixelId(typeof remote["meta_pixel_id"] === "string" ? remote["meta_pixel_id"] : "");
        setEnabled(remote["meta_pixel_enabled"] !== false);
        setClarityId(
          typeof remote["clarity_project_id"] === "string" ? remote["clarity_project_id"] : "",
        );
        setClarityEnabled(remote["clarity_enabled"] !== false);
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : "Impossible de charger les réglages.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const trimmed = pixelId.trim();
  const invalid = trimmed !== "" && !/^\d{8,20}$/.test(trimmed);
  // Only an env fallback can make a blank field still track: tell the owner.
  const envFallback = trimmed === "" ? resolveMetaPixelId(undefined) : "";

  const clarityTrimmed = clarityId.trim();
  const clarityInvalid = clarityTrimmed !== "" && !isValidClarityId(clarityTrimmed);
  const clarityEnvFallback = clarityTrimmed === "" ? resolveClarityId(undefined) : "";

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (invalid) {
      setError("L'identifiant du Pixel est composé uniquement de chiffres (15 ou 16 en général).");
      return;
    }
    if (clarityInvalid) {
      setError(
        "L'identifiant Clarity est composé de lettres et de chiffres, sans espaces (10 caractères en général).",
      );
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      await updateAdminSiteSettings({
        data: {
          key: SETTINGS_KEY,
          value: {
            meta_pixel_id: trimmed,
            meta_pixel_enabled: enabled,
            clarity_project_id: clarityTrimmed,
            clarity_enabled: clarityEnabled,
          },
        },
      });
      setMessage("Enregistré. Les visiteurs le voient dès leur prochain chargement de page.");
      setTimeout(() => setMessage(null), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-10 lg:p-12 space-y-6 sm:space-y-8">
      <div className="border-b border-border pb-6 sm:pb-8">
        <div className="flex items-center gap-2 text-gold">
          <Activity className="size-4" />
          <p className="text-xs font-medium uppercase tracking-[0.2em]">Paramètres Studio</p>
        </div>
        <h1 className="mt-1.5 font-display text-3xl sm:text-4xl md:text-5xl font-light">
          Suivi & Intégrations
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-muted-foreground max-w-2xl">
          Les identifiants des outils de mesure et la gestion sécurisée des boîtes mail du studio
          (mots de passe chiffrés côté serveur, jamais renvoyés au navigateur).
        </p>
      </div>

      {message && (
        <div
          role="status"
          className="flex items-center gap-3 rounded border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-400"
        >
          <Check className="size-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="max-w-2xl space-y-6">
        <div className="rounded-lg border border-border bg-card p-5 space-y-4">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Meta Pixel (Facebook & Instagram)
            </h2>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              Mesure les visites et les clics d'achat de vos pages pour vos publicités. Il ne se
              charge qu'après l'accord du visiteur (bandeau de cookies).
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pixel-id" className="text-xs font-medium text-foreground">
              Identifiant du Pixel
            </label>
            <input
              id="pixel-id"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={pixelId}
              onChange={(e) => setPixelId(e.target.value)}
              disabled={loading}
              placeholder="ex: 123456789012345"
              aria-invalid={invalid}
              className="w-full min-h-11 rounded-sm border border-border bg-background px-3 text-sm font-mono text-foreground focus:border-gold focus:outline-none disabled:opacity-60"
            />
            {invalid && (
              <p className="text-[11px] text-destructive">
                Chiffres uniquement, sans espaces ni lettres.
              </p>
            )}
            <p className="text-[11px] text-muted-foreground">
              Dans Meta : Gestionnaire d'événements → votre source de données → Paramètres → ID du
              Pixel.
            </p>
          </div>

          <label className="flex min-h-11 items-center gap-3 text-xs text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="size-4 accent-gold"
            />
            Pixel actif sur le site
          </label>

          {envFallback && enabled && (
            <p className="text-[11px] text-muted-foreground">
              Champ vide : l'identifiant de la configuration serveur ({envFallback}) est utilisé.
              Décochez « Pixel actif » pour tout couper.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-border bg-card p-5 space-y-4">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Microsoft Clarity (cartes de chaleur et enregistrements)
            </h2>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              Montre où les visiteurs cliquent et jusqu'où ils défilent, et enregistre des visites
              anonymisées pour voir où ils bloquent. Gratuit. Il ne se charge qu'après l'accord du
              visiteur (bandeau de cookies), jamais dans le back office.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="clarity-id" className="text-xs font-medium text-foreground">
              Identifiant du projet Clarity
            </label>
            <input
              id="clarity-id"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={clarityId}
              onChange={(e) => setClarityId(e.target.value)}
              disabled={loading}
              placeholder="ex: abcd1efg2h"
              aria-invalid={clarityInvalid}
              className="w-full min-h-11 rounded-sm border border-border bg-background px-3 text-sm font-mono text-foreground focus:border-gold focus:outline-none disabled:opacity-60"
            />
            {clarityInvalid && (
              <p className="text-[11px] text-destructive">
                Lettres et chiffres uniquement, sans espaces.
              </p>
            )}
            <p className="text-[11px] text-muted-foreground">
              Dans clarity.microsoft.com : votre projet → Settings → Overview → Project ID. Collez
              seulement l'identifiant, pas le code d'installation.
            </p>
          </div>

          <label className="flex min-h-11 items-center gap-3 text-xs text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={clarityEnabled}
              onChange={(e) => setClarityEnabled(e.target.checked)}
              className="size-4 accent-gold"
            />
            Clarity actif sur le site
          </label>

          {clarityEnvFallback && clarityEnabled && (
            <p className="text-[11px] text-muted-foreground">
              Champ vide : l'identifiant de la configuration serveur ({clarityEnvFallback}) est
              utilisé. Décochez « Clarity actif » pour tout couper.
            </p>
          )}
        </div>

        <div className="rounded-lg border border-border bg-card p-5 space-y-2 text-xs leading-relaxed text-muted-foreground">
          <p className="font-semibold uppercase tracking-wider text-foreground">À savoir</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              Le site envoie les visites de pages, les vues de produit et les clics sur « Acheter ».
            </li>
            <li>
              L'événement <strong className="text-foreground">Purchase</strong> vient de Chariow :
              collez le même identifiant dans Chariow, Paramètres → Avancés. Le jeton « Conversions
              API » se règle dans Paramètres → Marketing.
            </li>
            <li>
              Ajoutez une mention des cookies Meta et Microsoft Clarity dans la page Mentions
              légales.
            </li>
            <li>
              Dans Clarity, laissez le masquage des saisies activé (réglage par défaut) pour ne
              jamais enregistrer ce que les visiteurs tapent, par exemple leur email.
            </li>
          </ul>
        </div>

        <Button
          type="submit"
          variant="volka"
          size="volka"
          disabled={saving || loading}
          className="shadow-sm"
        >
          {saving ? (
            <Loader2 className="size-4 mr-1.5 animate-spin" />
          ) : (
            <Check className="size-4 mr-1.5" />
          )}
          {saving ? "Enregistrement..." : "Enregistrer"}
        </Button>
      </form>

      <div className="max-w-3xl border-t border-border pt-8">
        <MailAccountsManager compact />
      </div>
    </div>
  );
}
