import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";

import { SiteHeader } from "@/components/site-header";
import { TealBackground } from "@/components/teal-background";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics/tracker";
import { easeVolkaOut } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type PillarColumn = {
  slug: string;
  index: string;
  name: string;
  image: string;
  imageAlt: string;
};

type PillarHeroProps = {
  columns: PillarColumn[];
  activeSlug: string;
  /** "Pilier 1 sur 5" */
  position: string;
  question: string;
  intro: string;
  cta: string;
  auditLabel: string;
  backLabel: string;
  columnsLabel: string;
};

/**
 * Hero of a pillar page.
 *
 * The idea: the five pillars are one structure. They stand side by side as five columns; the one
 * you are on is wide and holds its photograph, the other four are dark columns that open a little
 * when hovered and take you to their page. On a phone the same five columns sit under the text.
 *
 * Motion: the columns rise from the ground one after the other, the photograph settles with a slow
 * drift, and a faint band of light travels down each dark column. Everything is transform, opacity
 * or clip-path, and it all stops for visitors who ask for reduced motion.
 */
const SHEEN_CSS = `
@keyframes pillar-sheen{0%{transform:translateY(-130%)}55%,100%{transform:translateY(340%)}}
.pillar-sheen{background:linear-gradient(to bottom,transparent,oklch(0.82 0.055 168.8 / .16),transparent);animation:pillar-sheen 8s ease-in-out infinite;will-change:transform}
@media (prefers-reduced-motion:reduce){.pillar-sheen{animation:none;opacity:0}}
`;

export function PillarHero({
  columns,
  activeSlug,
  position,
  question,
  intro,
  cta,
  auditLabel,
  backLabel,
  columnsLabel,
}: PillarHeroProps) {
  const reduce = useReducedMotion();

  return (
    <section className="relative isolate min-h-svh overflow-hidden bg-forest-black text-primary-foreground">
      <style>{SHEEN_CSS}</style>
      <TealBackground variant="quiet" />
      <SiteHeader variant="overlay" />

      <div className="relative mx-auto grid min-h-svh max-w-7xl gap-10 px-5 pb-12 pt-28 md:px-10 md:pt-36 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-end lg:gap-14 lg:px-14 lg:pb-16">
        {/* Text */}
        <div className="flex flex-col justify-end">
          <Link
            to="/"
            hash="services"
            className="animate-volka-fade inline-flex w-fit items-center gap-2 text-sm text-primary-foreground/60 transition-colors hover:text-primary-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {backLabel}
          </Link>

          <p className="animate-volka-rise animate-delay-100 mt-8 text-sm font-medium text-gold">
            {position}
          </p>

          <h1 className="animate-volka-rise animate-delay-200 mt-4 text-balance font-display text-[clamp(2.4rem,5vw,4.6rem)] font-light leading-[1.04] tracking-[-0.02em]">
            {question}
          </h1>

          <p className="animate-volka-rise animate-delay-350 mt-6 max-w-xl text-base font-light leading-relaxed text-primary-foreground/80 md:text-lg">
            {intro}
          </p>

          <div className="animate-volka-rise animate-delay-500 mt-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-8">
            <Button asChild variant="volka" size="volka" className="rounded-sm">
              <Link
                to="/start"
                search={{ pillar: activeSlug }}
                onClick={() =>
                  track("engagement", {
                    entityType: "general",
                    entityId: `pillar-${activeSlug}`,
                    source: "hero-cta",
                  })
                }
              >
                <span>{cta}</span>
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Link
              to="/audit"
              className="link-underline w-fit text-sm text-primary-foreground/80 transition-colors hover:text-primary-foreground"
            >
              {auditLabel}
            </Link>
          </div>
        </div>

        {/* The five columns */}
        <ul
          aria-label={columnsLabel}
          className="relative flex h-[300px] gap-1.5 sm:h-[360px] lg:h-[min(72vh,640px)] lg:gap-2"
        >
          {columns.map((column, i) => {
            const active = column.slug === activeSlug;
            return (
              <motion.li
                key={column.slug}
                className={cn(
                  "motion-safe-hidden relative min-w-0 basis-0 transition-[flex-grow] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                  active ? "grow-[4] lg:grow-[5]" : "grow-[1] lg:hover:grow-[1.7] lg:focus-within:grow-[1.7]",
                )}
                initial={reduce ? false : { clipPath: "inset(100% 0% 0% 0%)" }}
                animate={{ clipPath: "inset(0% 0% 0% 0%)" }}
                transition={{ duration: 1.1, delay: 0.25 + i * 0.09, ease: easeVolkaOut }}
                {...(active ? { "aria-current": "page" as const } : {})}
              >
                {active ? (
                  <div className="relative h-full overflow-hidden bg-forest">
                    <img
                      src={column.image}
                      alt={column.imageAlt}
                      fetchPriority="high"
                      decoding="async"
                      draggable={false}
                      className="animate-volka-drift absolute inset-0 size-full object-cover"
                    />
                    {/* Solid band under the label, so the text never sits on the picture itself */}
                    <div className="absolute inset-x-0 bottom-0 flex items-baseline gap-3 bg-forest-black/90 px-4 py-3 lg:px-5 lg:py-4">
                      <span className="font-display text-xl text-gold lg:text-2xl">{column.index}</span>
                      <span className="text-sm font-medium text-paper lg:text-base">{column.name}</span>
                    </div>
                  </div>
                ) : (
                  <Link
                    to="/approche/$slug"
                    params={{ slug: column.slug }}
                    aria-label={`${column.index} ${column.name}`}
                    className="group/col relative flex h-full flex-col items-center justify-between overflow-hidden bg-forest px-1 py-4 text-paper transition-colors duration-500 hover:bg-[oklch(0.33_0.06_172.6)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mint lg:py-5"
                  >
                    <span
                      aria-hidden="true"
                      className="pillar-sheen pointer-events-none absolute inset-x-0 top-0 h-1/3"
                      style={{ animationDelay: `${i * 1.3}s` }}
                    />
                    <span className="relative font-display text-lg text-mint/80 lg:text-2xl">
                      {column.index}
                    </span>
                    <span
                      aria-hidden="true"
                      className="relative rotate-180 text-sm tracking-wide text-paper/85 [writing-mode:vertical-rl] lg:text-base"
                    >
                      {column.name}
                    </span>
                  </Link>
                )}
              </motion.li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
