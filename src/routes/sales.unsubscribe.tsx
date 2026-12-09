import * as React from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { CheckCircle2, ShieldCheck, ArrowRight, Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitUnsubscribe } from "@/lib/sales/sales.functions";

const searchSchema = z.object({
  email: z.string().email().optional(),
  token: z.string().optional(),
  test: z.string().optional(),
});

export const Route = createFileRoute("/sales/unsubscribe")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Désabonnement — Volka Studio" },
    ],
  }),
  loader: ({ location }) => {
    const search = location.search as { email?: string; token?: string; test?: string };
    return {
      email: search.email ?? "",
      token: search.token ?? "",
    };
  },
  component: SalesUnsubscribePage,
});

function SalesUnsubscribePage() {
  const { email: initialEmail, token: initialToken } = Route.useLoaderData();
  const [emailInput, setEmailInput] = React.useState(initialEmail || "");
  const [confirmed, setConfirmed] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  // Le désabonnement n'est plus automatique à l'ouverture de la page : les antivirus et aperçus de
  // messagerie ouvrent les liens et désabonneraient des gens sans qu'ils l'aient demandé. Le lien
  // « un clic » de Gmail/Outlook passe, lui, par l'API (en-tête List-Unsubscribe).
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput) return;
    setLoading(true);
    try {
      const sameAsLink = emailInput.trim().toLowerCase() === initialEmail.trim().toLowerCase();
      await submitUnsubscribe({
        data: {
          email: emailInput,
          ...(sameAsLink && initialToken ? { token: initialToken } : {}),
        },
      });
      setConfirmed(true);
    } catch {
      setConfirmed(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-forest-black text-paper flex items-center justify-center p-6 selection:bg-mint selection:text-forest-black">
      <div className="max-w-md w-full bg-pine/60 border border-mint/20 rounded-2xl p-8 space-y-6 shadow-2xl backdrop-blur-xs text-center">
        {/* Emblem */}
        <div className="mx-auto size-12 rounded-full bg-mint/15 border border-mint/30 flex items-center justify-center text-mint">
          {confirmed ? <CheckCircle2 className="size-6 text-mint" /> : <Mail className="size-6 text-mint" />}
        </div>

        {confirmed ? (
          <div className="space-y-3">
            <h1 className="font-display text-3xl font-light text-paper">
              Désabonnement confirmé
            </h1>
            <p className="text-sm text-paper/80 font-sans leading-relaxed">
              Votre adresse a été retirée avec effet immédiat de toutes nos listes d'envoi. Vous ne
              recevrez plus de message de notre part.
            </p>
            <div className="p-3.5 rounded-lg bg-forest-black/50 border border-mint/15 text-xs text-mint/80 flex items-center justify-center gap-2">
              <ShieldCheck className="size-4 shrink-0 text-mint" />
              <span>Vous ne serez plus sollicité(e) par Volka Studio</span>
            </div>
            <div className="pt-4">
              <Link
                to="/"
                className="inline-flex items-center gap-2 text-xs font-semibold text-mint hover:underline"
              >
                Retourner sur le site principal <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-light text-paper">
                Gestion de vos préférences
              </h1>
              <p className="text-xs text-paper/70 font-sans leading-relaxed">
                Confirmez votre adresse pour ne plus recevoir d'emails de Volka Studio (prospection
                comme suivi après achat).
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 text-left">
              <Input
                type="email"
                required
                placeholder="votre.email@exemple.com"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="bg-forest-black/60 border-mint/30 text-paper text-xs placeholder:text-paper/40"
              />
              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-mint text-forest-black hover:bg-mint/90 font-semibold text-xs h-9"
              >
                {loading ? <Loader2 className="size-3.5 animate-spin" /> : "Me désabonner"}
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
