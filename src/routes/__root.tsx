import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useRef, type ReactNode } from "react";

import { MetaPixel } from "@/components/meta-pixel";
import { PageTransition, type TransitionPreset } from "@/components/page-transition";
import { I18nProvider, useI18n } from "@/i18n/context";
import { getVisitorPrefs } from "@/lib/locale/prefs.functions";
import { DEFAULT_PREFS } from "@/lib/locale/prefs";
import { localeFromHref } from "@/lib/locale/url";
import { seoLinks } from "@/lib/seo";
import { usePageTracking } from "@/lib/analytics/use-page-tracking";
import { getPublicSiteSettings } from "@/lib/admin/settings.functions";
import { ArrowUpRight, RotateCcw } from "lucide-react";

import appCss from "../styles.css?url";

function NotFoundComponent() {
  const { t } = useI18n();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-20 text-foreground">
      <div className="mx-auto max-w-md text-center">
        <img
          src="/vectors/404.svg"
          alt="404"
          width={612}
          height={408}
          className="mx-auto h-48 w-auto md:h-64 object-contain"
        />
        <p className="mt-8 text-xs font-semibold uppercase tracking-[0.2em] text-gold">404</p>
        <h1 className="mt-3 font-display text-4xl font-medium leading-tight md:text-6xl">
          {t.errors.notFoundTitle}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          {t.errors.notFoundMessage}
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 border border-primary bg-primary px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t.errors.goHome} <ArrowUpRight className="size-3.5" />
          </Link>
          <Link
            to="/cases"
            className="inline-flex items-center gap-2 border border-border px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-foreground transition-colors hover:border-primary"
          >
            {t.errors.seeOurWork}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  const { t } = useI18n();

  useEffect(() => {
    // Error boundary hook for error telemetry / reporting
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 py-20 text-foreground">
      <div className="mx-auto max-w-md text-center">
        <img
          src="/vectors/page_broken.svg"
          alt="Broken page"
          width={612}
          height={408}
          className="mx-auto h-48 w-auto md:h-64 object-contain"
        />
        <p className="mt-8 text-xs font-semibold uppercase tracking-[0.2em] text-gold">
          {t.errors.somethingWentWrong}
        </p>
        <h1 className="mt-3 font-display text-4xl font-medium leading-tight md:text-6xl">
          {t.errors.pageDidNotLoad}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          {t.errors.pageDidNotLoadMessage}
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-4">
          <button
            id="error-retry"
            type="button"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center gap-2 border border-primary bg-primary px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <RotateCcw className="size-3.5" /> {t.errors.tryAgain}
          </button>
          <a
            href="/"
            className="inline-flex items-center gap-2 border border-border px-6 py-3 text-xs font-medium uppercase tracking-[0.14em] text-foreground transition-colors hover:border-primary"
          >
            {t.errors.goHome}
          </a>
        </div>
      </div>
    </div>
  );
}

/** Keeps html[lang] in sync with the active locale and invalidates router when user switches language. */
function LangSync() {
  const { locale } = useI18n();
  const router = useRouter();
  const prevLocaleRef = useRef(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
    if (prevLocaleRef.current !== locale) {
      prevLocaleRef.current = locale;
      router.invalidate();
    }
  }, [locale, router]);

  return null;
}

/** First tab stop on every page: lets keyboard and screen-reader users jump past the header. */
function SkipLink() {
  const { locale } = useI18n();
  return (
    <a
      href="#main"
      onClick={(event) => {
        event.preventDefault();
        const main = document.querySelector<HTMLElement>("main");
        if (!main) return;
        main.setAttribute("tabindex", "-1");
        main.style.outline = "none";
        main.focus();
        main.scrollIntoView();
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-sm focus:bg-ochre focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-forest-black"
    >
      {locale === "fr" ? "Aller au contenu" : "Skip to content"}
    </a>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // The language comes from the address: "/en/..." is English, everything else French. The same
  // step builds the canonical and hreflang links for the page being shown (see lib/seo.ts).
  beforeLoad: ({ location }) => {
    const urlLocale = localeFromHref(location.publicHref);
    return { urlLocale, seoLinks: seoLinks(location.pathname, urlLocale) };
  },
  head: ({ match }) => ({
    // Instant navigation in Chrome: the pages a visitor is likely to open next are prepared in the
    // background (articles, case studies, products), every other public page is only fetched when
    // the pointer approaches. Never the admin, the API or the checkout redirects.
    scripts: [
      {
        type: "speculationrules",
        children: JSON.stringify({
          prerender: [
            {
              where: {
                and: [
                  { href_matches: ["/journal/*", "/cases/*", "/tools/*", "/en/journal/*", "/en/cases/*"] },
                  { not: { selector_matches: "[rel~=nofollow], [target=_blank]" } },
                ],
              },
              eagerness: "moderate",
            },
          ],
          prefetch: [
            {
              where: {
                and: [
                  { href_matches: "/*" },
                  { not: { href_matches: ["/admin/*", "/api/*", "/sales/*"] } },
                  { not: { selector_matches: "[rel~=nofollow], [target=_blank]" } },
                ],
              },
              eagerness: "conservative",
            },
          ],
        }),
      },
    ],
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      // Colours the browser bar on phones with the brand's deep green.
      { name: "theme-color", content: "#072C22" },
      { name: "author", content: "Volka" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Volka" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      // Favicons & Touch icons
      { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
      { rel: "icon", href: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
      { rel: "icon", href: "/favicon-16x16.png", type: "image/png", sizes: "16x16" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
      { rel: "manifest", href: "/site.webmanifest" },
      // Canonical + hreflang (fr, en, x-default) for public pages. One place for every page.
      ...(match.context?.seoLinks ?? []),
    ],
  }),
  // Language and currency for the first paint (cookie → browser/country → defaults).
  // Never blocks the page: any failure falls back to French and EUR.
  loader: async () => {
    try {
      const [prefs, appearance, tracking] = await Promise.allSettled([
        getVisitorPrefs(),
        getPublicSiteSettings({ data: { key: "appearance" } }),
        getPublicSiteSettings({ data: { key: "tracking" } }),
      ]);

      return {
        prefs: prefs.status === "fulfilled" ? prefs.value : DEFAULT_PREFS,
        appearance: appearance.status === "fulfilled" ? appearance.value : null,
        tracking: tracking.status === "fulfilled" ? tracking.value : null,
      };
    } catch (error) {
      console.error(error);
      return { prefs: DEFAULT_PREFS, appearance: null, tracking: null };
    }
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  // The language follows the address ("/en/..." is English), so the first paint is already right.
  const router = useRouter();
  const lang = localeFromHref(router.state.location.publicHref);
  return (
    <html lang={lang}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            // Add `.js` for SSR-safe motion reveals. The language is no longer read from a cookie
            // here: the address decides it.
            __html: "document.documentElement.classList.add('js');",
          }}
        />
        <noscript>
          <style
            dangerouslySetInnerHTML={{
              __html: ".motion-safe-hidden { opacity: 1 !important; transform: none !important; }",
            }}
          />
        </noscript>
        <HeadContent />
      </head>
      <body>
        {/* Visits without JavaScript: counted with the real page address (an <img> is not valid in <head>) */}
        <noscript>
          <img
            src={`/api/m/pixel.gif?p=${encodeURIComponent(router.state.location.pathname)}`}
            width="1"
            height="1"
            alt=""
            style={{ display: "none" }}
          />
        </noscript>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function AnalyticsListener() {
  usePageTracking();
  return null;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { prefs, appearance, tracking } = Route.useLoaderData();
  const { urlLocale } = Route.useRouteContext();

  // Read page-transition settings from appearance site_settings
  const transitionEnabled = (appearance as Record<string, unknown> | null)?.['transitionEnabled'] !== false;
  const transitionPreset = ((appearance as Record<string, unknown> | null)?.['transitionPreset'] as TransitionPreset | undefined) ?? "rise";

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider defaultLocale="fr" locale={urlLocale} initialPrefs={prefs}>
        {/* Analytics router navigation tracking */}
        <AnalyticsListener />
        {/* Keeps html[lang] in sync with the active locale and invalidates router loaders */}
        <LangSync />
        <SkipLink />
        {/* Meta Pixel + consent banner (inactive until a Pixel ID is saved in the back office) */}
        <MetaPixel tracking={tracking} />
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <PageTransition enabled={transitionEnabled} preset={transitionPreset}>
          <Outlet />
        </PageTransition>
      </I18nProvider>
    </QueryClientProvider>
  );
}
