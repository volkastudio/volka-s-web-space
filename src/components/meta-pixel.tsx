import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { useI18n } from "@/i18n/context";
import { useAdsConsent, writeConsent } from "@/lib/analytics/consent";
import { loadMetaPixel, resolveMetaPixelId, trackPixel } from "@/lib/analytics/meta-pixel";
import type { SiteSettingValue } from "@/lib/admin/settings.functions";

const COPY = {
  fr: {
    text: "Nous utilisons un cookie publicitaire (Meta) pour mesurer l'efficacité de nos annonces. Rien n'est activé sans votre accord.",
    more: "En savoir plus",
    accept: "Accepter",
    refuse: "Refuser",
    label: "Cookies publicitaires",
  },
  en: {
    text: "We use an advertising cookie (Meta) to measure how well our ads work. Nothing is switched on without your consent.",
    more: "Learn more",
    accept: "Accept",
    refuse: "Decline",
    label: "Advertising cookies",
  },
} as const;

/**
 * Meta Pixel + consent banner. Mounted once in the root.
 * - No Pixel ID (back office: Suivi & intégrations) or switched off there: renders nothing, tracks nothing.
 * - Not answered yet: shows the banner; the Pixel stays unloaded.
 * - Accepted: loads the Pixel and sends a PageView on every page change.
 * - Declined: nothing loads, the banner never comes back.
 * The admin area is never tracked.
 */
export function MetaPixel({ tracking }: { tracking: SiteSettingValue | null }) {
  const enabled = tracking?.["meta_pixel_enabled"] !== false;
  const pixelId = enabled ? resolveMetaPixelId(tracking?.["meta_pixel_id"]) : "";
  const consent = useAdsConsent();
  const { locale } = useI18n();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isAdmin = pathname.startsWith("/admin");
  const lastTracked = useRef<string | null>(null);

  useEffect(() => {
    if (!pixelId || isAdmin || consent !== "granted") return;
    loadMetaPixel(pixelId);
    if (lastTracked.current !== pathname) {
      lastTracked.current = pathname;
      trackPixel("PageView");
    }
  }, [pixelId, isAdmin, consent, pathname]);

  if (!pixelId || isAdmin || consent !== null) return null;

  const copy = COPY[locale === "en" ? "en" : "fr"];

  return (
    <section
      aria-label={copy.label}
      className="fixed inset-x-0 bottom-0 z-[90] border-t border-paper/15 bg-forest-black text-paper"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-5 py-3 md:flex-row md:items-center md:justify-between md:gap-8 md:py-4">
        <p className="text-xs leading-relaxed text-paper/85 md:text-sm">
          {copy.text}{" "}
          <Link to="/legal" className="underline underline-offset-4 hover:text-paper">
            {copy.more}
          </Link>
        </p>
        <div className="grid shrink-0 grid-cols-2 gap-3 md:flex">
          <button
            type="button"
            onClick={() => writeConsent("denied")}
            className="min-h-11 rounded-sm border border-paper/35 px-6 text-sm font-medium text-paper transition-colors hover:border-paper"
          >
            {copy.refuse}
          </button>
          <button
            type="button"
            onClick={() => writeConsent("granted")}
            className="min-h-11 rounded-sm bg-ochre px-6 text-sm font-semibold text-forest-black transition-colors hover:bg-ochre/90"
          >
            {copy.accept}
          </button>
        </div>
      </div>
    </section>
  );
}
