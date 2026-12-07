import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { useI18n } from "@/i18n/context";
import { useAdsConsent, writeConsent } from "@/lib/analytics/consent";
import { loadClarity, resolveClarityId } from "@/lib/analytics/clarity";
import { loadMetaPixel, resolveMetaPixelId, trackPixel } from "@/lib/analytics/meta-pixel";
import type { SiteSettingValue } from "@/lib/admin/settings.functions";

type Locale = "fr" | "en";

const COPY = {
  fr: {
    more: "En savoir plus",
    accept: "Accepter",
    refuse: "Refuser",
    label: "Cookies de mesure",
  },
  en: {
    more: "Learn more",
    accept: "Accept",
    refuse: "Decline",
    label: "Measurement cookies",
  },
} as const;

function bannerText(locale: Locale, meta: boolean, clarity: boolean): string {
  if (locale === "en") {
    const parts: string[] = [];
    if (meta) parts.push("measure how well our ads work (Meta)");
    if (clarity) parts.push("understand how the site is used, with anonymised visit recordings (Microsoft Clarity)");
    return `We use cookies to ${parts.join(" and ")}. Nothing is switched on without your consent.`;
  }
  const parts: string[] = [];
  if (meta) parts.push("mesurer l'efficacité de nos annonces (Meta)");
  if (clarity) parts.push("comprendre comment le site est utilisé, grâce à des enregistrements anonymisés des visites (Microsoft Clarity)");
  return `Nous utilisons des cookies pour ${parts.join(" et ")}. Rien n'est activé sans votre accord.`;
}

/**
 * Meta Pixel + Microsoft Clarity + the consent banner. Mounted once in the root.
 * - No ID saved for a tool (back office: Suivi & intégrations) or switched off there: that tool does nothing.
 * - Nothing configured: renders nothing at all.
 * - Not answered yet: shows the banner; no tool is loaded.
 * - Accepted: loads the tools (Pixel PageView on every page change; Clarity records the visit).
 * - Declined: nothing loads, the banner never comes back.
 * The admin area is never tracked.
 */
export function MetaPixel({ tracking }: { tracking: SiteSettingValue | null }) {
  const pixelEnabled = tracking?.["meta_pixel_enabled"] !== false;
  const pixelId = pixelEnabled ? resolveMetaPixelId(tracking?.["meta_pixel_id"]) : "";
  const clarityEnabled = tracking?.["clarity_enabled"] !== false;
  const clarityId = clarityEnabled ? resolveClarityId(tracking?.["clarity_project_id"]) : "";
  const consent = useAdsConsent();
  const { locale } = useI18n();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isAdmin = pathname.startsWith("/admin");
  const lastTracked = useRef<string | null>(null);

  useEffect(() => {
    if (isAdmin || consent !== "granted") return;
    if (clarityId) loadClarity(clarityId);
    if (pixelId) {
      loadMetaPixel(pixelId);
      if (lastTracked.current !== pathname) {
        lastTracked.current = pathname;
        trackPixel("PageView");
      }
    }
  }, [pixelId, clarityId, isAdmin, consent, pathname]);

  if ((!pixelId && !clarityId) || isAdmin || consent !== null) return null;

  const lang: Locale = locale === "en" ? "en" : "fr";
  const copy = COPY[lang];

  return (
    <section
      aria-label={copy.label}
      className="fixed inset-x-0 bottom-0 z-[90] border-t border-paper/15 bg-forest-black text-paper"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-5 py-3 md:flex-row md:items-center md:justify-between md:gap-8 md:py-4">
        <p className="text-xs leading-relaxed text-paper/85 md:text-sm">
          {bannerText(lang, pixelId !== "", clarityId !== "")}{" "}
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
