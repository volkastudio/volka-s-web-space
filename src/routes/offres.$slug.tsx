import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, ArrowLeft, ArrowRight, X } from "lucide-react";

import { ActionList } from "@/components/pillar/action-list";
import { ProcessSteps } from "@/components/pillar/process-steps";
import { ScrollProgress } from "@/components/pillar/scroll-progress";
import { SpotlightCard } from "@/components/pillar/spotlight-card";
import { CurrencySwitcher } from "@/components/currency-switcher";
import { TealBackground } from "@/components/teal-background";
import { Reveal } from "@/components/reveal";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SplitHeading } from "@/components/split-heading";
import { Button } from "@/components/ui/button";
import { getOffer, getLocalizedOffer, offers } from "@/data/offers";
import { useI18n } from "@/i18n/context";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/offres/$slug")({
  loader: ({ params }) => {
    const offer = getOffer(params.slug);
    if (!offer) throw notFound();
    return { offer };
  },
  head: ({ loaderData, match }) => {
    const isEn = match.context?.urlLocale === "en";
    const offer = loaderData?.offer;
    if (!offer) {
      return {
        meta: [
          { title: isEn ? "Offer not found — Volka Studio" : "Offre introuvable — Volka Studio" },
          { name: "robots", content: "noindex" },
        ],
      };
    }

    const seoMeta: Record<string, { fr: { title: string; description: string }; en: { title: string; description: string } }> = {
      "resoudre-un-probleme-precis": {
        fr: {
          title: "Résoudre un problème précis — Intervention ciblée dès 750 € | Volka Studio",
          description:
            "Une intervention ciblée pour débloquer un point de friction identifié : positionnement, conversion, flux CRM ou automatisation. Périmètre clair, dès 750 € HT.",
        },
        en: {
          title: "Solve a specific problem — Focused intervention from €750 | Volka Studio",
          description:
            "A focused engagement to fix one identified bottleneck: positioning, conversion, CRM workflows, or automation. Clear scope from €750 excl. VAT.",
        },
      },
      "construire-un-systeme-de-croissance-coherent": {
        fr: {
          title: "Construire un système de croissance cohérent — Dès 2 500 € | Volka Studio",
          description:
            "Reliez les bons éléments de votre activité : marque, site web, acquisition et suivi commercial coordonnés autour d'un même objectif. À partir de 2 500 € HT.",
        },
        en: {
          title: "Build a coherent growth system — From €2,500 | Volka Studio",
          description:
            "Connect the key parts of your business: brand, website, acquisition, and sales follow-up built around one growth objective. From €2,500 excl. VAT.",
        },
      },
      "faire-progresser-le-systeme-dans-la-duree": {
        fr: {
          title: "Accompagnement continu & Optimisation — Dès 500 €/mois | Volka Studio",
          description:
            "Accompagnement récurrent pour piloter, mesurer et optimiser votre système : campagnes, contenus, conversion et suivi commercial. À partir de 500 € HT/mois.",
        },
        en: {
          title: "Ongoing growth support — From €500/month | Volka Studio",
          description:
            "Recurring support to manage, measure, and refine your growth system: campaigns, content, conversion, and CRM follow-up. From €500/month excl. VAT.",
        },
      },
    };

    const localizedOffer = offer.translations[isEn ? "en" : "fr"];
    const entry = seoMeta[offer.slug];
    const currentSeo = entry
      ? entry[isEn ? "en" : "fr"]
      : {
          title: `${localizedOffer.name} — Volka Studio`,
          description: localizedOffer.tagline,
        };

    return {
      meta: [
        { title: currentSeo.title },
        { name: "description", content: currentSeo.description },
        { property: "og:title", content: currentSeo.title },
        { property: "og:description", content: currentSeo.description },
        { property: "og:type", content: "website" },
      ],
    };
  },
  component: OfferPage,
  notFoundComponent: OfferNotFound,
});

function OfferNotFound() {
  const { locale } = useI18n();
  const isFr = locale === "fr";

  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <section className="mx-auto max-w-4xl px-5 py-24 text-center md:px-10 md:py-32">
        <img
          src="/vectors/project_not_found.svg"
          alt="Offre introuvable"
          width={500}
          height={500}
          className="mx-auto h-48 w-auto md:h-64 object-contain"
        />
        <h1 className="mt-8 font-display text-4xl font-medium md:text-6xl">
          {isFr ? "Cette offre n'existe pas." : "This offer does not exist."}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          {isFr
            ? "L'offre que vous cherchez a peut-être évolué ou a été remplacée."
            : "The offer you're looking for may have been updated or moved."}
        </p>
        <Button asChild variant="volka" size="volka" className="mt-8">
          <Link to="/" hash="services">
            {isFr ? "Voir toutes nos offres" : "View all offers"}
          </Link>
        </Button>
      </section>
      <SiteFooter />
    </main>
  );
}

// Accent colour of the price, per offer
const offerAccent: Record<string, string> = {
  "01": "text-gold",
  "02": "text-mint",
  "03": "text-gold",
};

const sectionClass = "px-5 py-20 md:px-10 md:py-28 lg:px-14";
const headingClass =
  "font-display text-4xl font-light leading-[1.05] tracking-tight text-primary md:text-6xl";

function OfferPage() {
  const { offer: baseOffer } = Route.useLoaderData();
  const { locale, formatOfferPriceStructured, t } = useI18n();
  const isFr = locale === "fr";
  const offer = getLocalizedOffer(baseOffer, locale);
  const accent = offerAccent[offer.index] ?? "text-gold";
  const priceStructured = formatOfferPriceStructured(offer);

  // The mobile price bar only appears once the hero (which already shows the price) is scrolled past.
  const heroRef = useRef<HTMLElement>(null);
  const [showStickyBar, setShowStickyBar] = useState(false);
  useEffect(() => {
    const el = heroRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      setShowStickyBar(!!entry && !entry.isIntersecting);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Alternative offer recommendation from fitGuide
  const recommendedAlternative = offer.fitGuide.recommendedAlternativeSlug
    ? getOffer(offer.fitGuide.recommendedAlternativeSlug)
    : null;
  const localizedRecommended = recommendedAlternative
    ? getLocalizedOffer(recommendedAlternative, locale)
    : null;

  return (
    <main className="bg-background text-foreground">
      <ScrollProgress />

      {/* ─── Hero ─── */}
      <section
        ref={heroRef}
        className="relative isolate flex min-h-svh flex-col justify-between overflow-hidden bg-forest-black text-primary-foreground"
      >
        <TealBackground variant="glow" />
        <SiteHeader variant="overlay" />

        <div className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col justify-end px-5 pb-14 pt-32 md:px-10 md:pb-20 md:pt-40 lg:px-14">
          <Link
            to="/"
            hash="services"
            className="animate-volka-fade mb-8 inline-flex w-fit items-center gap-2 text-sm text-primary-foreground/60 transition-colors hover:text-primary-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> {t.offerDetail.backToOffers}
          </Link>

          <div className="grid gap-10 lg:grid-cols-[1fr_auto] lg:items-end">
            <div>
              <p className="animate-volka-rise animate-delay-100 flex items-baseline gap-4">
                <span
                  aria-hidden="true"
                  className="select-none font-display text-6xl font-light tracking-tighter text-white/20 sm:text-7xl md:text-8xl"
                >
                  {offer.index}
                </span>
                <span className="text-sm font-medium text-gold">
                  {t.offerDetail.formula} {offer.index}
                </span>
              </p>

              <h1 className="animate-volka-rise animate-delay-200 mt-4 text-balance font-display text-4xl font-medium leading-[0.98] tracking-tight sm:text-6xl md:text-7xl lg:text-8xl">
                {offer.name}
              </h1>

              <p className="animate-volka-rise animate-delay-350 mt-6 max-w-2xl text-lg font-light leading-relaxed text-primary-foreground/80 sm:text-xl">
                {offer.tagline}
              </p>
            </div>

            {/* Price: a solid panel, not glass, so the figures are always readable */}
            <div className="animate-volka-rise animate-delay-500 flex flex-col gap-5 rounded-sm bg-forest p-6 sm:p-8 lg:min-w-[340px]">
              <div className="flex flex-col gap-1">
                <span className="text-sm text-primary-foreground/70">{priceStructured.prefix}</span>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span
                    className={`font-display text-4xl font-bold tabular-nums tracking-tight sm:text-5xl md:text-6xl ${accent}`}
                  >
                    {priceStructured.amount}
                  </span>
                  {priceStructured.vatNote && (
                    <span className="text-sm font-medium text-primary-foreground/70">
                      {priceStructured.vatNote}
                    </span>
                  )}
                  {priceStructured.suffix && (
                    <span className="text-base font-light text-primary-foreground/70 sm:text-lg">
                      {priceStructured.suffix}
                    </span>
                  )}
                </div>
              </div>

              <CurrencySwitcher variant="dark" />

              <Button
                asChild
                variant="volka"
                size="volka"
                className="mt-1 h-auto min-h-12 w-full whitespace-normal rounded-sm py-3 text-left"
              >
                <Link to="/start" search={{ offer: offer.id }}>
                  <span className="min-w-0">{offer.cta}</span>
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Mobile price bar (appears after the hero) ─── */}
      <div
        aria-hidden={!showStickyBar}
        {...(!showStickyBar ? { inert: true } : {})}
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 flex items-center justify-between bg-forest-black px-5 py-3.5 transition-transform duration-300 md:hidden",
          showStickyBar ? "translate-y-0" : "pointer-events-none translate-y-full",
        )}
      >
        <div className="flex min-w-0 flex-col">
          <span className="text-xs text-primary-foreground/70">{priceStructured.prefix}</span>
          <div className="flex items-baseline gap-1.5">
            <span className={`font-display text-2xl font-bold ${accent}`}>
              {priceStructured.amount}
            </span>
            {priceStructured.vatNote && (
              <span className="text-xs text-primary-foreground/70">{priceStructured.vatNote}</span>
            )}
            {priceStructured.suffix && (
              <span className="text-xs text-primary-foreground/70">{priceStructured.suffix}</span>
            )}
          </div>
        </div>

        <Button asChild variant="volka" size="sm" className="shrink-0 rounded-sm px-4 text-xs">
          <Link to="/start" search={{ offer: offer.id }}>
            <span>{isFr ? "Démarrer" : "Start"}</span>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>

      {/* ─── The situation, how it works, what the price means ─── */}
      <section className={cn(sectionClass, "bg-background")}>
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
          <Reveal>
            <p className="text-balance font-display text-3xl font-light leading-snug text-primary md:text-5xl">
              {offer.pitch}
            </p>
          </Reveal>

          <Reveal delay={120}>
            <div className="space-y-10">
              <div>
                <h2 className="font-display text-2xl font-medium text-primary md:text-3xl">
                  {isFr ? "Comment ça se passe" : "How it works"}
                </h2>
                <p className="mt-3 text-base font-light leading-relaxed text-foreground/85 md:text-lg">
                  {offer.howItWorks}
                </p>
              </div>

              <div className="rounded-sm bg-ivory p-6 md:p-7">
                <h2 className="text-base font-medium text-gold-ink">
                  {isFr ? "Ce que signifie le tarif de départ" : "What the starting price means"}
                </h2>
                <p className="mt-2 text-base font-light leading-relaxed text-foreground/85">
                  {offer.priceMeaning}
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ─── Scope ─── */}
      <section className={cn(sectionClass, "bg-ivory")}>
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SplitHeading as="h2" className={headingClass}>
              {t.offerDetail.whatsIncluded}
            </SplitHeading>
            <Reveal delay={150}>
              <p className="mt-5 max-w-sm text-base font-light leading-relaxed text-muted-foreground md:text-lg">
                {t.offerDetail.whatsIncludedSubtitle}
              </p>
            </Reveal>
          </div>

          <div>
            <ActionList size="md" actions={offer.includes.map((item) => ({ title: item }))} />
            <p className="mt-10 max-w-3xl text-xs leading-relaxed text-muted-foreground">
              {t.offers.pricingNote}
            </p>
          </div>
        </div>
      </section>

      {/* ─── Is it the right fit? ─── */}
      <section className={cn(sectionClass, "relative isolate overflow-hidden bg-forest text-paper")}>
        <TealBackground variant="quiet" />
        <div className="relative mx-auto max-w-7xl">
          <div className="max-w-3xl">
            <SplitHeading
              as="h2"
              className="font-display text-4xl font-light leading-[1.05] tracking-tight text-paper md:text-6xl"
            >
              {isFr ? "Cette offre vous correspond-elle ?" : "Is this the right fit for you?"}
            </SplitHeading>
            <Reveal delay={150}>
              <p className="mt-5 max-w-xl text-base font-light leading-relaxed text-paper/80 md:text-lg">
                {t.offerDetail.fitGuideSubtitle}
              </p>
            </Reveal>
          </div>

          <div className="mt-12 grid gap-4 md:mt-16 md:grid-cols-2 md:gap-6">
            <Reveal delay={100} className="h-full">
              <SpotlightCard className="h-full">
                <div className="p-6 md:p-8">
                  <h3 className="font-display text-2xl font-medium text-mint md:text-3xl">
                    {t.offerDetail.forYouIfTitle}
                  </h3>
                  <ul className="mt-6 space-y-5">
                    {offer.fitGuide.forYouIf.map((q) => (
                      <li key={q} className="flex items-start gap-4 text-base font-light leading-relaxed text-paper/90">
                        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-sm bg-mint text-forest">
                          <Check className="size-4" aria-hidden="true" />
                        </span>
                        <span>{q}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </SpotlightCard>
            </Reveal>

            <Reveal delay={200} className="h-full">
              <SpotlightCard className="h-full">
                <div className="p-6 md:p-8">
                  <h3 className="font-display text-2xl font-medium text-paper md:text-3xl">
                    {t.offerDetail.notForYouIfTitle}
                  </h3>
                  <ul className="mt-6 space-y-5">
                    {offer.fitGuide.notForYouIf.map((q) => (
                      <li key={q} className="flex items-start gap-4 text-base font-light leading-relaxed text-paper/80">
                        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-sm bg-paper/15 text-paper">
                          <X className="size-4" aria-hidden="true" />
                        </span>
                        <span>{q}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </SpotlightCard>
            </Reveal>
          </div>

          {/* Orientation */}
          <Reveal delay={150}>
            <div className="mt-4 flex flex-col gap-6 rounded-sm bg-forest-black p-6 md:mt-6 md:flex-row md:items-center md:justify-between md:p-8">
              <div className="max-w-3xl">
                <h3 className="text-base font-medium text-gold">{t.offerDetail.orientationTitle}</h3>
                <p className="mt-2 text-base font-light leading-relaxed text-paper md:text-lg">
                  {offer.fitGuide.guidance}
                </p>
              </div>

              {localizedRecommended && recommendedAlternative && (
                <Button
                  asChild
                  className="h-auto min-h-12 w-full justify-between whitespace-normal rounded-sm bg-paper/10 px-5 py-3 text-left font-medium text-paper transition-colors hover:bg-gold hover:text-forest-black md:w-auto md:shrink-0"
                >
                  <Link to="/offres/$slug" params={{ slug: recommendedAlternative.slug }}>
                    <span className="min-w-0">{localizedRecommended.name}</span>
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
              )}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ─── Process ─── */}
      <section className={cn(sectionClass, "bg-background")}>
        <div className="mx-auto max-w-7xl">
          <div className="max-w-3xl">
            <SplitHeading as="h2" className={headingClass}>
              {t.offerDetail.howItWorksTitle}
            </SplitHeading>
          </div>
          <div className="mt-14 md:mt-20">
            <ProcessSteps steps={t.offerDetail.steps} />
          </div>
        </div>
      </section>

      {/* ─── The three offers ─── */}
      <section className={cn(sectionClass, "bg-ivory")}>
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <SplitHeading as="h2" className={cn(headingClass, "max-w-3xl")}>
              {t.offerDetail.compareTitle}
            </SplitHeading>
            <Reveal delay={150}>
              <p className="max-w-md text-base font-light leading-relaxed text-muted-foreground">
                {t.offerDetail.compareSubtitle}
              </p>
            </Reveal>
          </div>

          <div className="mt-12 grid grid-cols-1 items-stretch gap-4 md:mt-16 md:grid-cols-3 md:gap-6">
            {offers.map((item, index) => {
              const loc = getLocalizedOffer(item, locale);
              const p = formatOfferPriceStructured(item);
              const isCurrent = item.id === baseOffer.id;

              return (
                <Reveal key={item.id} delay={index * 100} className="h-full">
                  <div
                    className={cn(
                      "flex h-full flex-col justify-between rounded-sm p-6 transition-colors duration-300 md:p-8",
                      isCurrent ? "bg-forest text-paper" : "bg-background hover:bg-muted",
                    )}
                  >
                    <div>
                      <p className={cn("text-sm font-medium", isCurrent ? "text-gold" : "text-gold-ink")}>
                        {isCurrent ? t.offerDetail.currentOffer : `${t.offerDetail.formula} ${item.index}`}
                      </p>

                      <h3 className="mt-3 font-display text-2xl font-medium leading-snug md:text-3xl">
                        {loc.name}
                      </h3>

                      <div className="mt-4 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                        <span className={cn("text-sm", isCurrent ? "text-paper/70" : "text-muted-foreground")}>
                          {p.prefix}
                        </span>
                        <span className="font-display text-3xl font-bold tabular-nums">{p.amount}</span>
                        {p.vatNote && (
                          <span className={cn("text-sm", isCurrent ? "text-paper/70" : "text-muted-foreground")}>
                            {p.vatNote}
                          </span>
                        )}
                        {p.suffix && (
                          <span className={cn("text-sm", isCurrent ? "text-paper/70" : "text-muted-foreground")}>
                            {p.suffix}
                          </span>
                        )}
                      </div>

                      <p
                        className={cn(
                          "mt-4 text-base font-light leading-relaxed",
                          isCurrent ? "text-paper/85" : "text-foreground/80",
                        )}
                      >
                        {loc.tagline}
                      </p>
                    </div>

                    <div className="mt-8">
                      {isCurrent ? (
                        <Button
                          asChild
                          className="h-auto min-h-12 w-full justify-between whitespace-normal rounded-sm border-none bg-ochre px-5 py-3 text-left font-semibold text-forest-black hover:bg-ochre/90"
                        >
                          <Link to="/start" search={{ offer: item.id }}>
                            <span className="min-w-0">{loc.cta}</span>
                            <ArrowUpRight className="size-4" aria-hidden="true" />
                          </Link>
                        </Button>
                      ) : (
                        <Link
                          to="/offres/$slug"
                          params={{ slug: item.slug }}
                          className="group inline-flex items-center gap-2 text-sm font-medium text-primary transition-colors hover:text-gold-ink"
                        >
                          <span>{t.offerDetail.viewOffer}</span>
                          <ArrowUpRight
                            className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </Link>
                      )}
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
