import { createFileRoute, Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { lazy, Suspense, useMemo } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  Compass,
  Megaphone,
  MousePointerClick,
  Handshake,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import {
  FeatureCarousel,
  type FeatureCarouselItem,
} from "@/components/ui/feature-carousel";
import { track } from "@/lib/analytics/tracker";

// Service pillar images (local .webp, lazy-loaded by the carousel)
import imgPerception from "@/assets/service-perception.webp";
import imgAcquisition from "@/assets/service-acquisition.webp";
import imgConversion from "@/assets/service-conversion.webp";
import imgSales from "@/assets/service-sales.webp";
import imgAutomation from "@/assets/service-automation.webp";

import { CountUp } from "@/components/count-up";
import { CurrencySwitcher } from "@/components/currency-switcher";
import { CursorFollower } from "@/components/cursor-follower";
import { ImageReveal } from "@/components/image-reveal";
import { LiquidGlassCard } from "@/components/liquid-glass-card";
import { Marquee } from "@/components/marquee";
import { LazyOnView } from "@/components/lazy-on-view";
import { Reveal } from "@/components/reveal";
import { ServiceSwiper } from "@/components/service-swiper";
import { SplitHeading } from "@/components/split-heading";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { TealBackground } from "@/components/teal-background";
import { Button } from "@/components/ui/button";
import { getStaticCaseStudies, getStaticCaseStudy } from "@/data/case-studies";
import { getStaticPost } from "@/data/posts";
import { getStudioSpecialists } from "@/data/specialists";
import { getFeaturedCaseStudies } from "@/lib/cases.functions";
import { getRecentPosts } from "@/lib/posts.functions";
import { cleanAlt, polishPost } from "@/lib/content-text";
import { offers, getLocalizedOffer } from "@/data/offers";
import { pillars } from "@/data/pillars";
import { useI18n } from "@/i18n/context";
import { absoluteUrl } from "@/lib/seo";

// The globe (WebGL + its component) is loaded only when the visitor scrolls near it.
const TestimonialGlobe = lazy(() =>
  import("@/components/ui/testimonial-globe").then((m) => ({ default: m.TestimonialGlobe })),
);

export const Route = createFileRoute("/")({
  loader: async () => {
    const [featuredStudies, recentPosts] = await Promise.all([
      getFeaturedCaseStudies(),
      getRecentPosts(),
    ]);
    return { featuredStudies, recentPosts };
  },
  component: Index,
  head: ({ match }) => {
    const isEn = match.context?.urlLocale === "en";
    const title = isEn
      ? "Volka Studio — Integrated Growth Systems"
      : "Volka Studio — Solutions digitales intégrées";
    const description = isEn
      ? "Volka brings together strategy, brand identity, technology, marketing, sales, and automation to remove friction and make your growth systems work as one."
      : "Volka réunit stratégie, marque, technologie, marketing, vente et automatisation pour résoudre vos points de friction et faire fonctionner vos systèmes de croissance.";
    const ogDescription = isEn
      ? "Having the right pieces is not enough: they have to work together. Discover Volka Studio's integrated approach."
      : "Avoir les bons éléments ne suffit pas. Encore faut-il qu'ils travaillent ensemble. Découvrez l'approche intégrée de Volka Studio.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: ogDescription },
        { property: "og:type", content: "website" },
        { property: "og:url", content: absoluteUrl(isEn ? "/en" : "/") },
        { property: "og:image", content: absoluteUrl("/og-image.jpg") },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ProfessionalService",
            name: "Volka",
            url: "https://volkastudio.com",
            description: isEn
              ? "Volka builds the systems behind business growth: Perception, Acquisition, Conversion, Sales, and Automation."
              : "Volka construit les systèmes qui soutiennent la croissance des entreprises : Perception, Acquisition, Conversion, Ventes et Automatisation.",
            sameAs: ["https://linkedin.com/company/volkastudio"],
            address: {
              "@type": "PostalAddress",
              addressLocality: "Cotonou",
              addressCountry: "BJ",
            },
            areaServed: ["FR", "BE", "CH", "BJ", "CI", "SN", "TG", "EU"],
            priceRange: "€€€",
          }),
        },
      ],
    };
  },
});

// Icon map: one icon per pillar, keyed by zero-based index (01→0 … 05→4)
const SERVICE_ICONS: LucideIcon[] = [
  Compass,         // 01 Perception  — compass for orientation / direction
  Megaphone,       // 02 Acquisition — megaphone for reaching an audience
  MousePointerClick, // 03 Conversion  — click for the decisive action
  Handshake,       // 04 Ventes       — handshake for a completed deal
  Workflow,        // 05 Automatisation — workflow for connected steps
];

// Image map: one local .webp per pillar, keyed by zero-based index
const SERVICE_IMAGES = [
  imgPerception,
  imgAcquisition,
  imgConversion,
  imgSales,
  imgAutomation,
];

/**
 * Builds the FeatureCarouselItem[] from i18n service items.
 * Nothing about services is hardcoded inside the carousel component.
 */
function serviceCarouselItems(
  items: { number: string; title: string; description: string; imageAlt?: string; keywords?: string[] }[],
  linkLabel: string,
): FeatureCarouselItem[] {
  return items.map((item, idx) => {
    const icon = SERVICE_ICONS[idx] as LucideIcon | undefined;
    const image = (SERVICE_IMAGES[idx] ?? SERVICE_IMAGES[0]) as string;
    const pillarSlug = pillars[idx]?.slug;
    const result: FeatureCarouselItem = {
      id: `service-${item.number}`,
      label: item.title,
      description: item.description,
      image,
      imageAlt: item.imageAlt ?? item.title,
    };
    if (pillarSlug !== undefined) {
      result.link = { slug: pillarSlug, label: linkLabel };
    }
    if (icon !== undefined) {
      result.icon = icon;
    }
    if (item.keywords !== undefined) {
      result.tags = item.keywords;
    }
    return result;
  });
}

/** Scroll-arrow: pulses once then settles — no infinite bounce */
function ScrollArrow({ label }: { label: string }) {
  const shouldReduce = useReducedMotion();
  return (
    <a href="#about" className="group flex items-center gap-3 text-xs font-medium uppercase tracking-[0.16em]">
      {label}{" "}
      <span className="flex size-10 items-center justify-center border border-primary-foreground/35 transition-colors duration-300 group-hover:border-mint group-hover:bg-mint group-hover:text-primary">
        <motion.span
          animate={shouldReduce ? {} : { y: [0, 6, 0, 4, 0] }}
          transition={{ duration: 1.4, delay: 1.8, ease: "easeInOut", repeat: 0 }}
          style={{ display: "inline-flex" }}
        >
          <ArrowDown className="size-4" />
        </motion.span>
      </span>
    </a>
  );
}

function Index() {
  const { featuredStudies, recentPosts } = Route.useLoaderData();
  const { locale, t, formatOfferPrice, formatOfferPriceStructured } = useI18n();

  // People on the globe, and the three latest journal articles (both switch language reactively).
  const specialists = useMemo(() => getStudioSpecialists(locale), [locale]);
  const latestPosts = (recentPosts ?? [])
    .map((p) => polishPost(getStaticPost(p.slug, locale) || p, locale))
    .slice(0, 3);

  // Localized case studies that switch reactively on locale toggle (supports up to 4 concepts)
  const displayedCases = (
    featuredStudies && featuredStudies.length > 0
      ? featuredStudies.map((s) => getStaticCaseStudy(s.slug, locale) || s)
      : getStaticCaseStudies(locale)
  ).slice(0, 4);

  return (
    <main className="bg-background text-foreground">
      {/* ─── Hero ─── */}
      <section className="relative isolate min-h-svh overflow-hidden bg-forest-black text-primary-foreground">
        {/* Code-made background: teal slats + slow moving light (no image) */}
        <TealBackground variant="lines" />

        <SiteHeader variant="overlay" />

        <div className="relative mx-auto flex min-h-svh max-w-7xl flex-col justify-end px-5 pt-28 pb-12 md:px-10 md:pt-36 md:pb-20 lg:px-14">
          <p className="animate-volka-rise text-xs font-medium uppercase tracking-[0.24em] text-gold">
            {t.hero.eyebrow}
          </p>

          {/* Desktop: exactly two lines, a little larger. The size follows the screen width so the
              first line always fits; on phones and tablets the lines wrap naturally. */}
          <div className="mt-6 max-w-5xl lg:max-w-none">
            <h1
              className="font-display text-[2.9rem] font-light leading-[1.02] tracking-[-0.025em] sm:text-6xl md:text-7xl lg:text-[clamp(3.25rem,6vw,5.75rem)] text-balance lg:text-wrap"
            >
              {/* Line 1 */}
              <span className="animate-volka-rise animate-delay-100 block overflow-hidden lg:whitespace-nowrap">
                {t.hero.titleLine1}
              </span>
              {/* Line 2 — slightly delayed */}
              <span className="animate-volka-rise animate-delay-200 block overflow-hidden lg:whitespace-nowrap">
                <span className="italic text-mint font-light">{t.hero.titleLine2}</span>
              </span>
            </h1>
          </div>

          <div className="animate-volka-fade animate-delay-350 mt-8 border-t border-primary-foreground/25" />

          <div className="animate-volka-rise animate-delay-350 flex flex-col gap-7 pt-7 md:flex-row md:items-end md:justify-between">
            <div className="flex flex-col gap-5 max-w-xl">
              <p className="text-base font-light leading-relaxed text-primary-foreground/80 md:text-lg">
                <span className="md:hidden">{t.hero.subtitleShort}</span>
                <span className="hidden md:inline">{t.hero.subtitle}</span>
              </p>
              {/* Phone: one clear action. The desktop header already has "Start a project". */}
              <div className="md:hidden">
                <Button asChild variant="volka" size="volka" className="w-full rounded-sm">
                  <Link to="/start">
                    <span>{t.hero.cta}</span>
                    <ArrowUpRight className="size-4" />
                  </Link>
                </Button>
              </div>
            </div>
            {/* Desktop: scroll to the approach */}
            <div className="hidden md:block">
              <ScrollArrow label={t.hero.seeApproach} />
            </div>
          </div>
        </div>
      </section>

      {/* ─── Stats band ─── */}
      <section className="border-b border-border bg-ivory px-5 py-12 md:px-10 lg:px-14">
        <Reveal>
          <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 md:grid-cols-4">
            <div className="flex flex-col gap-1">
              <p className="font-display text-4xl sm:text-5xl font-medium text-primary md:text-6xl">
                <CountUp to={40} suffix="+" />
              </p>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                {t.stats.stat1Label}
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-display text-4xl sm:text-5xl font-medium text-primary md:text-6xl">
                <CountUp to={5} suffix="+" />
              </p>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                {t.stats.stat2Label}
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-display text-4xl sm:text-5xl font-medium text-primary md:text-6xl">
                <CountUp to={12} />
              </p>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                {t.stats.stat3Label}
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-display text-4xl sm:text-5xl font-medium text-primary md:text-6xl">
                <CountUp to={95} suffix="%" />
              </p>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                {t.stats.stat4Label}
              </p>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ─── Marquee ribbon ─── */}
      <section className="border-y border-border/80 bg-background py-3.5 md:py-4">
        <Marquee speed={32} items={t.marquee} variant="light" />
      </section>

      {/* ─── Studio ─── */}
      <section id="about" className="px-5 pt-20 pb-5 md:px-10 md:pt-28 md:pb-6 lg:px-14">
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.7fr_1.3fr]">
          <Reveal>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
              {t.studio.eyebrow}
            </p>
          </Reveal>
          <div>
            <SplitHeading
              as="h2"
              className="max-w-4xl font-display text-5xl font-medium leading-[0.98] md:text-7xl"
            >
              {t.studio.title}
            </SplitHeading>
            <Reveal delay={200}>
              <div className="mt-10 grid gap-8 md:grid-cols-2">
                <p className="text-base font-light leading-relaxed text-muted-foreground">
                  {t.studio.p1}
                </p>
                <p className="text-base font-light leading-relaxed text-muted-foreground">
                  {t.studio.p2}
                </p>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ─── Independent professionals: the globe stops on each profile ─── */}
      <section className="border-b border-border">
        <LazyOnView minHeight={640}>
          <Suspense fallback={<div style={{ minHeight: 640 }} aria-hidden="true" />}>
            <TestimonialGlobe
              items={specialists}
              heading={t.globe.heading}
              caption={t.globe.caption}
              autoplay
              autoRotate
              interval={4000}
              showStats={false}
              labels={t.globe.labels}
              className="py-5 md:py-10"
            />
          </Suspense>
        </LazyOnView>
      </section>

      {/* ─── Selected Work (Concepts sélectionnés: up to 4 concepts) ─── */}
      <section id="work" className="border-b border-border bg-forest px-5 py-20 text-primary-foreground md:px-10 md:py-28 lg:px-14">
        <div className="mx-auto max-w-7xl">
          <Reveal>
            <div className="mb-14 flex items-end justify-between">
              <div>
                <p className="text-xs font-mono uppercase tracking-[0.2em] text-mint">
                  {t.work.eyebrow}
                </p>
                <h2 className="mt-3 font-display text-4xl sm:text-5xl md:text-6xl font-light tracking-tight text-balance">
                  {t.work.headingPlain}{" "}
                  <span className="italic text-mint font-light">{t.work.headingEm}</span>
                </h2>
              </div>
              <Link
                to="/cases"
                className="hidden text-xs uppercase tracking-[0.16em] text-primary-foreground/60 transition-colors hover:text-mint md:block"
              >
                {t.work.allCases}
              </Link>
            </div>
          </Reveal>

          {/* Up to 4 concepts grid */}
          <div className="grid gap-12 md:grid-cols-2 md:gap-x-12 md:gap-y-16">
            {displayedCases.map((study, index) => (
              <Reveal key={study.slug} delay={index * 100}>
                <article className={index % 2 === 1 ? "md:mt-16" : ""}>
                  <Link to="/cases/$slug" params={{ slug: study.slug }} className="group block">
                    <CursorFollower label={t.work.viewProject}>
                      <div className="aspect-[4/3] overflow-hidden rounded-sm bg-primary">
                        <ImageReveal delay={index * 80}>
                          <motion.img
                            src={study.image}
                            alt={cleanAlt(study.imageAlt, study.client)}
                            width={1600}
                            height={1200}
                            loading="lazy"
                            className="h-full w-full object-cover"
                            style={{ viewTransitionName: `case-cover-${study.slug}` }}
                            whileHover={{ scale: 1.04 }}
                            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                          />
                        </ImageReveal>
                      </div>
                    </CursorFollower>
                    <div className="mt-5 flex items-start justify-between gap-4">
                      <div>
                        <h3 className="font-display text-3xl transition-colors group-hover:text-mint">
                          {study.client}
                        </h3>
                        <p className="mt-1 text-sm text-primary-foreground/60">
                          {study.discipline} · {study.sector}
                        </p>
                      </div>
                      <motion.span
                        whileHover={{ x: 4, y: -4 }}
                        transition={{ type: "spring", stiffness: 400, damping: 20 }}
                        className="mt-2 inline-flex"
                      >
                        <ArrowUpRight className="size-5 text-gold transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                      </motion.span>
                    </div>
                  </Link>
                </article>
              </Reveal>
            ))}
          </div>

          <Link
            to="/cases"
            className="mt-12 inline-flex items-center gap-3 text-xs font-medium uppercase tracking-[0.16em] md:hidden"
          >
            {t.work.allCases} <ArrowUpRight className="size-4" />
          </Link>
        </div>
      </section>

      {/* ─── Services / The 5 Pillars ─── */}
      <section id="services" className="px-5 py-20 md:px-10 md:py-28 lg:px-14">
        <div className="mx-auto max-w-7xl">

          {/* ── Section heading — full-width above both views ── */}
          <Reveal>
            <div className="mb-10 md:mb-14">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                {t.services.eyebrow}
              </p>
              <h2 className="mt-4 max-w-4xl font-display text-4xl font-light leading-[1.05] tracking-tight text-primary text-balance sm:text-5xl md:text-6xl">
                {t.services.headline}
              </h2>
              <p className="mt-5 max-w-2xl text-base font-light leading-relaxed text-muted-foreground md:text-lg">
                {t.services.subtitle}
              </p>
            </div>
          </Reveal>

          {/* ── Phone: swipeable cards (hidden from md up, where the carousel takes over) ── */}
          <Reveal>
            <ServiceSwiper
              items={t.services.items.map((item, i) => ({
                id: `service-${item.number}`,
                number: item.number,
                title: item.title,
                description: item.description,
                problem: t.services.problems[i],
                image: (SERVICE_IMAGES[i] ?? SERVICE_IMAGES[0]) as string,
                imageAlt: item.imageAlt ?? item.title,
                tags: item.keywords,
                slug: pillars[i]?.slug,
                linkLabel: t.services.pillarCta,
              }))}
              ariaLabel={t.services.carouselAriaLabel ?? t.services.eyebrow}
            />
          </Reveal>

          {/* ── Tablet + Desktop carousel (hidden below md) ── */}
          <div className="hidden md:block">
            <Reveal>
              <FeatureCarousel
                items={serviceCarouselItems(t.services.items, t.services.pillarCta)}
                ariaLabel={t.services.carouselAriaLabel ?? t.services.eyebrow}
                autoPlayMs={3000}
                hint={t.services.carouselHint}
                onSelect={(item, index) => {
                  track("engagement", {
                    entityType: "general",
                    entityId: `service-pillar-${index + 1}`,
                    source: "carousel-chip",
                    metadata: { pillar: item.id, label: item.label },
                  });
                }}
              />
            </Reveal>

          </div>

          {/* ── The key reassurance as a real sentence, with an action (phone and desktop) ── */}
          <Reveal delay={200}>
            <div className="mt-12 flex flex-col gap-6 md:mt-16 md:flex-row md:items-center md:justify-between md:gap-12">
              <p className="max-w-2xl font-display text-2xl font-light leading-snug text-primary text-balance md:text-4xl">
                {t.services.tagline}
              </p>
              <Button asChild className="w-full shrink-0 rounded-sm bg-ochre px-8 py-3.5 text-forest-black font-semibold hover:bg-ochre/90 shadow-md border-none min-h-12 inline-flex items-center justify-center gap-2 md:w-auto">
                <Link to="/start">
                  <span>{t.services.taglineCta}</span>
                  <ArrowUpRight className="size-4" />
                </Link>
              </Button>
            </div>
          </Reveal>

        </div>
      </section>

      {/* ─── Pricing / The 3 Offers (Dark Glass Architecture) ─── */}
      <section id="offers" className="relative isolate overflow-hidden border-b border-border bg-forest-black px-5 py-14 sm:py-20 md:px-10 md:py-28 lg:px-14 text-paper">
        {/* Soft liquid ambient lighting orbs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 left-1/4 h-80 w-80 rounded-full bg-mint/10 blur-3xl animate-liquid-glow"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 right-1/4 h-80 w-80 rounded-full bg-ochre/15 blur-3xl animate-liquid-glow"
          style={{ animationDelay: "3s" }}
        />

        <div className="relative z-10 mx-auto max-w-7xl">
          <Reveal>
            <div className="mb-8 sm:mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <p className="text-xs font-mono uppercase tracking-[0.2em] text-mint">
                  {t.offers.eyebrow}
                </p>
                <h2 className="mt-3 font-display text-3xl sm:text-4xl md:text-6xl font-light text-paper tracking-tight text-balance">
                  {t.offers.headingPlain}{" "}
                  <span className="italic text-mint font-light">{t.offers.headingEm}</span>.
                </h2>
              </div>
              <p className="text-xs font-mono uppercase tracking-[0.16em] text-paper/60">
                {t.offers.subtitle}
              </p>
            </div>
          </Reveal>

          <div className="mb-8 flex justify-start md:justify-end">
            <CurrencySwitcher variant="dark" />
          </div>

          {/* 3-card clean architecture matching Strategy Document */}
          <div className="grid grid-cols-1 gap-4 md:gap-6 md:grid-cols-3 items-stretch">
            {offers.slice(0, 3).map((offer, index) => {
              const localized = getLocalizedOffer(offer, locale);
              const p = formatOfferPriceStructured(offer);
              const isFeatured = index === 1;

              return (
                // On phones the recommended offer comes first instead of sitting in the middle.
                <Reveal
                  key={offer.id}
                  delay={index * 100}
                  className={`h-full min-w-0 ${isFeatured ? "order-first md:order-none" : ""}`}
                >
                  <LiquidGlassCard
                    variant="dark"
                    className={`flex h-full w-full min-w-0 flex-col p-5 sm:p-6 md:p-8 rounded-xl border transition-all duration-300 ${
                      isFeatured
                        ? "ring-1 ring-mint/60 bg-pine/50 border-mint/50 shadow-2xl relative md:-translate-y-2 md:backdrop-blur-md"
                        : "bg-pine/20 border-paper/15 text-paper hover:border-mint/40 hover:bg-pine/30 md:backdrop-blur-md"
                    }`}
                  >
                    {/* Header: index + recommended badge */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-sm border border-paper/20 bg-paper/5 px-2.5 py-0.5 text-[11px] font-mono font-medium text-paper/70">
                        {offer.index}
                      </span>
                      {isFeatured && (
                        <span className="rounded-sm border border-mint/30 bg-mint/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-mint">
                          {t.offers.recommended}
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <h3 className="mt-4 md:mt-5 font-display text-2xl md:text-3xl font-light leading-tight text-paper">
                      {localized.name}
                    </h3>

                    {/* Elevated Price Block */}
                    <div className="my-4 md:my-5 md:rounded-xl md:border md:border-paper/15 md:bg-paper/5 md:p-4 transition-colors">
                      <span className="block text-[10px] font-mono uppercase tracking-[0.2em] text-paper/50">
                        {p.prefix}
                      </span>
                      <div className="mt-1 flex items-baseline flex-wrap gap-x-1.5 gap-y-0.5">
                        <span className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-paper tabular-nums">
                          {p.amount}
                        </span>
                        {p.vatNote && (
                          <span className="text-[11px] font-mono uppercase tracking-wider text-mint font-medium">
                            {p.vatNote}
                          </span>
                        )}
                        {p.suffix && (
                          <span className="text-sm font-normal text-paper/60">
                            {p.suffix}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Tagline */}
                    <p className="text-sm leading-relaxed text-paper/75 md:min-h-[44px]">
                      {localized.tagline}
                    </p>

                    {/* Key inclusions preview */}
                    <div className="my-5 hidden space-y-2 border-t border-paper/15 pt-4 md:block">
                      <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-paper/50">
                        {t.offers.whatsIncluded}
                      </p>
                      <ul className="space-y-2">
                        {localized.includes.slice(0, 3).map((item, itemIdx) => (
                          <li key={itemIdx} className="flex items-start gap-2 text-xs leading-relaxed text-paper/85">
                            <span className="mt-0.5 flex size-3.5 shrink-0 items-center justify-center rounded-full bg-mint/15 text-mint">
                              <Check className="size-2.5" />
                            </span>
                            <span className="line-clamp-2">{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Action buttons (Ochre rectangular buttons) */}
                    <div className="mt-5 flex flex-col gap-2 md:mt-auto md:gap-2.5 md:pt-2">
                      <Button
                        asChild
                        className={`h-auto min-h-12 w-full justify-between whitespace-normal rounded-sm px-5 py-3 text-left transition-all active:scale-[0.98] md:px-6 ${
                          isFeatured
                            ? "bg-ochre text-forest-black font-semibold hover:bg-ochre/90 shadow-xl border-none"
                            : "bg-paper/10 border border-paper/20 text-paper font-medium hover:bg-paper/20 hover:border-mint/50"
                        }`}
                      >
                        <Link to="/start" search={{ offer: offer.id }}>
                          <span className="min-w-0">{localized.cta}</span>
                          <ArrowUpRight className="size-4" />
                        </Link>
                      </Button>
                      <Link
                        to="/offres/$slug"
                        params={{ slug: offer.slug }}
                        className="text-center text-[11px] font-mono uppercase tracking-[0.16em] text-paper/50 transition-colors hover:text-mint py-1"
                      >
                        {t.offers.learnMore}
                      </Link>
                    </div>
                  </LiquidGlassCard>
                </Reveal>
              );
            })}
          </div>

          <p className="mt-8 sm:mt-10 text-center text-xs leading-relaxed text-paper/50 max-w-3xl mx-auto">
            {t.offers.pricingNote}
          </p>
        </div>
      </section>

      {/* ─── Free Audit block ─── */}
      <section id="audit" className="border-t border-border bg-ivory px-5 pt-16 pb-12 md:px-10 md:pt-24 md:pb-16 lg:px-14">
        <div className="mx-auto max-w-7xl">
          <Reveal>
            <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <p className="text-xs font-medium uppercase tracking-[0.2em] text-gold-ink">
                  {t.auditSection.eyebrow}
                </p>
                <h2 className="mt-3 font-display text-3xl sm:text-4xl font-light md:text-5xl text-primary">
                  {t.auditSection.headingPlain}{" "}
                  <span className="italic text-primary font-light">{t.auditSection.headingEm}</span>.
                </h2>
                <p className="mt-4 text-sm md:text-base leading-relaxed text-muted-foreground">
                  {t.auditSection.body}
                </p>
                <p className="mt-2 text-xs text-muted-foreground/75">
                  {t.auditSection.disclaimer}
                </p>
              </div>
              <div className="shrink-0">
                <Button asChild className="w-full sm:w-auto rounded-sm bg-ochre px-8 py-3.5 text-forest-black font-semibold hover:bg-ochre/90 shadow-md border-none min-h-12 inline-flex items-center justify-center gap-2">
                  <Link to="/audit">
                    <span>{t.auditSection.cta}</span>
                    <ArrowUpRight className="size-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ─── Journal: the three latest articles (same background as the audit block) ─── */}
      {latestPosts.length > 0 && (
        <section id="journal" className="bg-ivory px-5 pt-12 pb-16 md:px-10 md:pt-16 md:pb-24 lg:px-14">
          <div className="mx-auto max-w-7xl">
            <Reveal>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <h2 className="max-w-2xl font-display text-3xl font-light text-primary text-balance sm:text-4xl md:text-5xl">
                  {t.journal.title}
                </h2>
                <Link
                  to="/journal"
                  className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-primary transition-colors hover:text-gold-ink"
                >
                  <span>{t.journal.allArticles}</span>
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </Reveal>

            {/* Phone: swipe sideways. From tablet up: three columns. One reveal for the whole row,
                so cards that start off screen are never stuck invisible. */}
            <Reveal className="-mx-5 mt-10 flex snap-x snap-mandatory scroll-pl-5 gap-4 overflow-x-auto px-5 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:px-0 lg:gap-8">
              {latestPosts.map((post) => (
                <div
                  key={post.slug}
                  className="w-[80%] max-w-[340px] shrink-0 snap-start md:w-auto md:max-w-none"
                >
                  <article>
                    <Link to="/journal/$slug" params={{ slug: post.slug }} className="group block">
                      <div className="aspect-[16/10] overflow-hidden rounded-sm bg-muted">
                        {post.cover_image && (
                          <img
                            src={post.cover_image}
                            alt={post.cover_alt || post.title}
                            loading="lazy"
                            className="size-full object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none"
                          />
                        )}
                      </div>
                      <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground">
                        {post.tags[0] && <span className="font-medium text-terracotta">{post.tags[0]}</span>}
                        <span>
                          {post.reading_time_minutes} {t.journal.minRead}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-2xl leading-snug text-primary transition-colors group-hover:text-gold-ink">
                        {post.title}
                      </h3>
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                        {post.excerpt}
                      </p>
                    </Link>
                  </article>
                </div>
              ))}
            </Reveal>
          </div>
        </section>
      )}

      {/* ─── Footer / CTA ─── */}
      <SiteFooter />
    </main>
  );
}
