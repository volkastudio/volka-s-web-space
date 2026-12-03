import { createFileRoute, Link, notFound } from "@tanstack/react-router";

import imgPerception from "@/assets/service-perception.webp";
import imgAcquisition from "@/assets/service-acquisition.webp";
import imgConversion from "@/assets/service-conversion.webp";
import imgSales from "@/assets/service-sales.webp";
import imgAutomation from "@/assets/service-automation.webp";

import { ActionList } from "@/components/pillar/action-list";
import { ConnectionRail } from "@/components/pillar/connection-rail";
import { Faq } from "@/components/pillar/faq";
import { PillarHero } from "@/components/pillar/pillar-hero";
import { ScrollProgress } from "@/components/pillar/scroll-progress";
import { SpotlightCard } from "@/components/pillar/spotlight-card";
import { SymptomCheck, type OfferChoice } from "@/components/pillar/symptom-check";
import { Reveal } from "@/components/reveal";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SplitHeading } from "@/components/split-heading";
import { TealBackground } from "@/components/teal-background";
import { Button } from "@/components/ui/button";
import { getLocalizedOffer, getOffer } from "@/data/offers";
import { getPillar, pillars, type Pillar, type PillarSlug } from "@/data/pillars";
import { useI18n } from "@/i18n/context";
import { localizedUrl } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/approche/$slug")({
  loader: ({ params }) => {
    const pillar = getPillar(params.slug);
    if (!pillar) throw notFound();
    return { pillar };
  },
  head: ({ loaderData, match }) => {
    const isEn = match.context?.urlLocale === "en";
    const pillar = loaderData?.pillar;
    if (!pillar) {
      return {
        meta: [
          { title: isEn ? "Page not found — Volka Studio" : "Page introuvable — Volka Studio" },
          { name: "robots", content: "noindex" },
        ],
      };
    }

    const locale = isEn ? "en" : "fr";
    const copy = pillar.copy[locale];
    const url = localizedUrl(`/approche/${pillar.slug}`, locale);

    return {
      meta: [
        { title: copy.metaTitle },
        { name: "description", content: copy.metaDescription },
        { property: "og:title", content: copy.metaTitle },
        { property: "og:description", content: copy.metaDescription },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Service",
            name: copy.name,
            description: copy.metaDescription,
            url,
            provider: { "@type": "Organization", name: "Volka", url: localizedUrl("/", locale) },
            areaServed: ["FR", "BE", "CH", "BJ", "CI", "SN", "TG", "EU"],
          }),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: copy.faq.map((item) => ({
              "@type": "Question",
              name: item.q,
              acceptedAnswer: { "@type": "Answer", text: item.a },
            })),
          }),
        },
      ],
    };
  },
  component: PillarPage,
  notFoundComponent: PillarNotFound,
});

const IMAGES: Record<PillarSlug, string> = {
  perception: imgPerception,
  acquisition: imgAcquisition,
  conversion: imgConversion,
  ventes: imgSales,
  automatisation: imgAutomation,
};

function PillarNotFound() {
  const { locale } = useI18n();
  const isFr = locale === "fr";
  return (
    <main className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <section className="mx-auto max-w-4xl px-5 py-24 text-center md:px-10 md:py-32">
        <h1 className="font-display text-4xl font-medium md:text-6xl">
          {isFr ? "Cette page n'existe pas." : "This page does not exist."}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
          {isFr
            ? "Les cinq piliers sont présentés sur la page d'accueil."
            : "The five pillars are presented on the home page."}
        </p>
        <Button asChild variant="volka" size="volka" className="mt-8">
          <Link to="/" hash="services">
            {isFr ? "Voir les cinq piliers" : "See the five pillars"}
          </Link>
        </Button>
      </section>
      <SiteFooter />
    </main>
  );
}

const sectionClass = "px-5 py-20 md:px-10 md:py-28 lg:px-14";

function PillarPage() {
  const { pillar } = Route.useLoaderData();
  const { locale, t, formatOfferPrice } = useI18n();
  const isFr = locale === "fr";
  const tr = (fr: string, en: string) => (isFr ? fr : en);
  const copy = pillar.copy[locale];

  const position = pillars.findIndex((p) => p.slug === pillar.slug) + 1;

  const columns = pillars.map((p, i) => ({
    slug: p.slug,
    index: p.index,
    name: p.copy[locale].name,
    image: IMAGES[p.slug],
    imageAlt: t.services.items[i]?.imageAlt ?? p.copy[locale].name,
  }));

  const toChoice = (slug: string): OfferChoice | null => {
    const offer = getOffer(slug);
    if (!offer) return null;
    const localized = getLocalizedOffer(offer, locale);
    return {
      id: offer.id,
      slug: offer.slug,
      name: localized.name,
      tagline: localized.tagline,
      price: formatOfferPrice(offer),
    };
  };
  const fewOffer = toChoice(pillar.offerFit.few);
  const manyOffer = toChoice(pillar.offerFit.many);

  const link = (slug: Pillar["upstreamSlug"], text: string | null) => {
    if (!slug || !text) return null;
    const target = getPillar(slug);
    if (!target) return null;
    return { slug: target.slug, name: target.copy[locale].name, text };
  };
  const upstream = link(pillar.upstreamSlug, copy.upstream);
  const downstream = link(pillar.downstreamSlug, copy.downstream);

  const faqItems = [
    ...copy.faq,
    {
      q: tr("Je ne sais pas par où commencer. Que faire ?", "I don't know where to start. What should I do?"),
      a: tr(
        "Décrivez votre situation dans le formulaire, ou demandez l'audit gratuit. Nous vous indiquons le pilier à traiter en premier, même si ce n'est pas celui-ci.",
        "Describe your situation in the form, or request the free audit. We tell you which pillar to tackle first, even if it isn't this one.",
      ),
    },
  ];

  const cta = tr("Décrire mon problème", "Describe my problem");

  return (
    <main className="bg-background text-foreground">
      <ScrollProgress />

      <PillarHero
        columns={columns}
        activeSlug={pillar.slug}
        position={tr(`Pilier ${position} sur ${pillars.length}`, `Pillar ${position} of ${pillars.length}`)}
        question={copy.question}
        intro={copy.intro}
        cta={cta}
        auditLabel={tr("Demander l'audit gratuit", "Request the free audit")}
        backLabel={tr("Les cinq piliers", "The five pillars")}
        columnsLabel={tr("Les cinq piliers", "The five pillars")}
      />

      {/* ─── Do you recognise this? (the live part) ─── */}
      <section className={cn(sectionClass, "bg-background")}>
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SplitHeading
              as="h2"
              className="font-display text-4xl font-light leading-[1.05] tracking-tight text-primary md:text-6xl"
            >
              {tr("Reconnaissez-vous la situation ?", "Do you recognise this?")}
            </SplitHeading>
            <Reveal delay={150}>
              <p className="mt-5 max-w-sm text-base font-light leading-relaxed text-muted-foreground md:text-lg">
                {tr(
                  "Cochez ce qui vous ressemble. La page vous indique par où commencer.",
                  "Tick what sounds like you. The page tells you where to start.",
                )}
              </p>
            </Reveal>
          </div>

          {fewOffer && manyOffer && (
            <Reveal delay={100}>
              <SymptomCheck
                pillarSlug={pillar.slug}
                symptoms={copy.symptoms}
                offers={{ few: fewOffer, many: manyOffer }}
                copy={{
                  none: tr(
                    "Cochez ce qui vous ressemble pour voir par où commencer.",
                    "Tick what sounds like you to see where to start.",
                  ),
                  few: tr(
                    "Un point précis à débloquer. Cette formule suffit probablement pour commencer.",
                    "One specific point to unblock. This engagement is probably enough to start.",
                  ),
                  many: tr(
                    "Plusieurs éléments sont touchés. Un système coordonné sera plus efficace.",
                    "Several things are affected. A coordinated system will work better.",
                  ),
                  note: tr(
                    "Indication, pas un devis. Le périmètre exact se précise avec vous.",
                    "A guide, not a quote. The exact scope is settled with you.",
                  ),
                  counter: (count, total) => tr(`${count} sur ${total}`, `${count} of ${total}`),
                  cta,
                  details: tr("Voir le détail de la formule", "See the details of this engagement"),
                }}
              />
            </Reveal>
          )}
        </div>
      </section>

      {/* ─── What we do ─── */}
      <section className={cn(sectionClass, "bg-ivory")}>
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SplitHeading
              as="h2"
              className="font-display text-4xl font-light leading-[1.05] tracking-tight text-primary md:text-6xl"
            >
              {tr("Ce que nous faisons", "What we do")}
            </SplitHeading>
            <Reveal delay={150}>
              <p className="mt-5 max-w-sm text-base font-light leading-relaxed text-muted-foreground md:text-lg">
                {tr(
                  "Nous partons de votre situation. Voici ce que cela couvre le plus souvent.",
                  "We start from your situation. This is what it most often covers.",
                )}
              </p>
            </Reveal>
          </div>
          <ActionList actions={copy.actions} />
        </div>
      </section>

      {/* ─── What you receive ─── */}
      <section className={cn(sectionClass, "relative isolate overflow-hidden bg-forest text-paper")}>
        <TealBackground variant="quiet" />
        <div className="relative mx-auto max-w-7xl">
          <div className="max-w-3xl">
            <SplitHeading
              as="h2"
              className="font-display text-4xl font-light leading-[1.05] tracking-tight text-paper md:text-6xl"
            >
              {tr("Ce que vous recevez", "What you receive")}
            </SplitHeading>
            <Reveal delay={150}>
              <p className="mt-5 max-w-xl text-base font-light leading-relaxed text-paper/80 md:text-lg">
                {tr(
                  "Des livrables concrets, que vous gardez et que votre équipe peut réutiliser.",
                  "Concrete deliverables you keep and your team can reuse.",
                )}
              </p>
            </Reveal>
          </div>

          {/* Two rows, wide and narrow swapped, so the grid does not read as four identical cards. */}
          <div className="mt-12 grid gap-4 md:mt-16 lg:grid-cols-6 lg:gap-5">
            {copy.deliverables.map((item, i) => (
              <Reveal
                key={item.title}
                delay={i * 90}
                className={cn(
                  "h-full",
                  i === 0 || i === 3 ? "lg:col-span-4" : "lg:col-span-2",
                )}
              >
                <SpotlightCard className="h-full">
                  <div className="flex h-full flex-col justify-between gap-10 p-6 md:p-8">
                    <h3 className="font-display text-2xl font-medium leading-snug text-paper md:text-3xl">
                      {item.title}
                    </h3>
                    <p className="max-w-md text-base font-light leading-relaxed text-paper/80">
                      {item.text}
                    </p>
                  </div>
                </SpotlightCard>
              </Reveal>
            ))}
          </div>

          <p className="mt-10 max-w-3xl text-xs leading-relaxed text-paper/60">
            {t.offers.pricingNote}
          </p>
        </div>
      </section>

      {/* ─── How it connects ─── */}
      <section className={cn(sectionClass, "bg-background")}>
        <div className="mx-auto max-w-7xl">
          <div className="max-w-3xl">
            <SplitHeading
              as="h2"
              className="font-display text-4xl font-light leading-[1.05] tracking-tight text-primary md:text-6xl"
            >
              {tr("Un pilier ne travaille jamais seul.", "No pillar works alone.")}
            </SplitHeading>
            <Reveal delay={150}>
              <p className="mt-5 max-w-xl text-base font-light leading-relaxed text-muted-foreground md:text-lg">
                {tr(
                  "Voici où celui-ci se place dans le système, et ce dont il dépend.",
                  "Here is where this one sits in the system, and what it depends on.",
                )}
              </p>
            </Reveal>
          </div>

          <div className="mt-14 md:mt-20">
            <ConnectionRail
              items={pillars.map((p) => ({
                slug: p.slug,
                index: p.index,
                name: p.copy[locale].name,
              }))}
              activeSlug={pillar.slug}
              upstream={upstream}
              downstream={downstream}
              labels={{
                here: tr("Vous êtes ici", "You are here"),
                before: tr("Avant", "Before"),
                next: tr("Ensuite", "Next"),
              }}
            />
          </div>
        </div>
      </section>

      {/* ─── Questions ─── */}
      <section className={cn(sectionClass, "bg-ivory")}>
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <SplitHeading
            as="h2"
            className="font-display text-4xl font-light leading-[1.05] tracking-tight text-primary md:text-6xl lg:sticky lg:top-28 lg:self-start"
          >
            {tr("Questions fréquentes", "Common questions")}
          </SplitHeading>
          <Reveal delay={100}>
            <Faq items={faqItems} />
          </Reveal>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
