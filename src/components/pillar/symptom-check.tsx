import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics/tracker";
import { easeVolkaOut } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type OfferChoice = {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  /** Already formatted for the visitor's currency, e.g. "À partir de 750 € HT". */
  price: string;
};

type SymptomCheckProps = {
  pillarSlug: string;
  symptoms: string[];
  copy: {
    none: string;
    few: string;
    many: string;
    note: string;
    /** "2 sur 4" */
    counter: (count: number, total: number) => string;
    cta: string;
    details: string;
  };
  offers: { few: OfferChoice; many: OfferChoice };
};

/**
 * The live part of a pillar page: the visitor ticks the situations that sound like theirs, a meter
 * fills up, and the offer that fits appears with its price and a button that opens the project
 * form already pointing at this pillar.
 *
 * It is a plain list of checkboxes, so it works with a keyboard, a screen reader and a thumb.
 * Nothing is sent anywhere: ticking is only a way to read the page.
 */
export function SymptomCheck({ pillarSlug, symptoms, copy, offers }: SymptomCheckProps) {
  const reduce = useReducedMotion();
  const [checked, setChecked] = useState<boolean[]>(() => symptoms.map(() => false));

  const total = symptoms.length;
  const count = checked.filter(Boolean).length;
  const tier: "none" | "few" | "many" = count === 0 ? "none" : count * 2 > total ? "many" : "few";
  const offer = tier === "many" ? offers.many : offers.few;

  const toggle = (index: number) =>
    setChecked((prev) => prev.map((value, i) => (i === index ? !value : value)));

  const fast = reduce ? { duration: 0 } : { duration: 0.35, ease: easeVolkaOut };

  return (
    <div>
      <ul className="space-y-2.5">
        {symptoms.map((text, i) => {
          const on = checked[i] === true;
          return (
            <li key={text}>
              <label
                className={cn(
                  "group flex cursor-pointer items-start gap-4 rounded-sm px-5 py-4 transition-colors duration-300 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring md:px-6 md:py-5",
                  on ? "bg-forest text-paper" : "bg-ivory text-foreground hover:bg-muted",
                )}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={on}
                  onChange={() => toggle(i)}
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-sm border transition-colors duration-300",
                    on
                      ? "border-mint bg-mint text-forest"
                      : "border-foreground/35 group-hover:border-foreground/60",
                  )}
                >
                  <svg viewBox="0 0 24 24" className="size-4" fill="none">
                    <motion.path
                      d="M5 12.5l4.5 4.5L19 7"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={false}
                      animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }}
                      transition={fast}
                    />
                  </svg>
                </span>
                <span className="text-base font-light leading-snug md:text-lg">{text}</span>
              </label>
            </li>
          );
        })}
      </ul>

      {/* Meter */}
      <div className="mt-6 flex items-center gap-4" aria-hidden="true">
        <div className="flex flex-1 gap-1.5">
          {symptoms.map((text, i) => (
            <div key={text} className="h-1.5 flex-1 overflow-hidden rounded-[1px] bg-foreground/10">
              <motion.div
                className="h-full origin-left bg-gold"
                initial={false}
                animate={{ scaleX: i < count ? 1 : 0 }}
                transition={reduce ? { duration: 0 } : { duration: 0.5, delay: i * 0.04, ease: easeVolkaOut }}
              />
            </div>
          ))}
        </div>
        <div className="relative h-6 min-w-[4.5rem] overflow-hidden text-right text-sm text-muted-foreground">
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={count}
              className="absolute right-0 top-0 whitespace-nowrap"
              initial={reduce ? false : { y: 14, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reduce ? { opacity: 0 } : { y: -14, opacity: 0 }}
              transition={fast}
            >
              {copy.counter(count, total)}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>

      {/* Result */}
      <div aria-live="polite" className="mt-8">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tier === "none" ? "none" : offer.slug}
            initial={reduce ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={fast}
          >
            {tier === "none" ? (
              <p className="font-display text-2xl font-light leading-snug text-muted-foreground md:text-3xl">
                {copy.none}
              </p>
            ) : (
              <div className="rounded-sm bg-forest-black p-6 text-paper md:p-8">
                <p className="max-w-xl font-display text-2xl font-light leading-snug md:text-3xl">
                  {tier === "many" ? copy.many : copy.few}
                </p>

                <div className="mt-6 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                  <div className="min-w-0">
                    <p className="text-lg font-medium text-mint">{offer.name}</p>
                    <p className="mt-1 max-w-md text-sm font-light leading-relaxed text-paper/75">
                      {offer.tagline}
                    </p>
                    <p className="mt-3 font-display text-3xl font-medium tabular-nums text-paper">
                      {offer.price}
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center md:flex-col md:items-stretch">
                    <Button
                      asChild
                      className="h-auto min-h-12 rounded-sm border-none bg-ochre px-6 py-3 font-semibold text-forest-black hover:bg-ochre/90"
                    >
                      <Link
                        to="/start"
                        search={{ offer: offer.id, pillar: pillarSlug }}
                        onClick={() =>
                          track("engagement", {
                            entityType: "general",
                            entityId: `pillar-${pillarSlug}`,
                            source: "symptom-check-cta",
                            metadata: { symptoms: count, offer: offer.slug },
                          })
                        }
                      >
                        <span>{copy.cta}</span>
                        <ArrowUpRight className="size-4" aria-hidden="true" />
                      </Link>
                    </Button>
                    <Link
                      to="/offres/$slug"
                      params={{ slug: offer.slug }}
                      className="link-underline w-fit text-sm text-paper/80 transition-colors hover:text-paper"
                    >
                      {copy.details}
                    </Link>
                  </div>
                </div>

                <p className="mt-6 text-xs leading-relaxed text-paper/60">{copy.note}</p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
