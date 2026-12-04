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
};

type SymptomCheckProps = {
  pillarSlug: string;
  symptoms: string[];
  copy: {
    none: string;
    few: string;
    many: string;
    note: string;
    cta: string;
  };
  offers: { few: OfferChoice; many: OfferChoice };
};

/**
 * The live part of a pillar page: the visitor ticks the situations that sound like theirs.
 *
 * Nothing appears or disappears: one sentence changes in place, and the button below opens the
 * project form already filled in with what was ticked (pillar, the matching engagement, and the
 * situations themselves as the start of the description).
 *
 * It is a plain list of checkboxes, so it works with a keyboard, a screen reader and a thumb.
 * Nothing is sent anywhere until the form itself is submitted.
 */
export function SymptomCheck({ pillarSlug, symptoms, copy, offers }: SymptomCheckProps) {
  const reduce = useReducedMotion();
  const [checked, setChecked] = useState<boolean[]>(() => symptoms.map(() => false));

  const total = symptoms.length;
  const count = checked.filter(Boolean).length;
  const tier: "none" | "few" | "many" = count === 0 ? "none" : count * 2 > total ? "many" : "few";
  const recommended = tier === "none" ? null : tier === "many" ? offers.many : offers.few;
  const verdict = tier === "none" ? copy.none : tier === "many" ? copy.many : copy.few;
  const ticked = checked.flatMap((value, i) => (value ? [i] : [])).join(",");

  const toggle = (index: number) =>
    setChecked((prev) => prev.map((value, i) => (i === index ? !value : value)));

  const fast = reduce ? { duration: 0 } : { duration: 0.35, ease: easeVolkaOut };

  return (
    <div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {symptoms.map((text, i) => {
          const on = checked[i] === true;
          return (
            <li key={text} className="flex">
              <label
                className={cn(
                  "group relative flex min-h-[7rem] w-full cursor-pointer flex-col justify-between gap-5 overflow-hidden border p-5 transition-colors duration-300 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring sm:min-h-[9.5rem] sm:gap-6 md:p-6",
                  on
                    ? "border-forest bg-forest text-paper"
                    : "border-primary/15 bg-ivory text-foreground hover:border-primary/40",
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
                    "flex size-6 shrink-0 items-center justify-center rounded-sm border transition-colors duration-300",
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
                <span className="font-display text-xl font-light leading-snug md:text-2xl">{text}</span>
                <motion.span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-gold"
                  initial={false}
                  animate={{ scaleX: on ? 1 : 0 }}
                  transition={fast}
                />
              </label>
            </li>
          );
        })}
      </ul>

      {/* One sentence that changes in place */}
      <div aria-live="polite" className="mt-8 min-h-[5.5rem] md:min-h-[5rem]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={tier}
            className={cn(
              "font-display text-2xl font-light leading-snug md:text-3xl",
              tier === "none" ? "text-muted-foreground" : "text-primary",
            )}
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={fast}
          >
            {verdict}
            {recommended && <span className="sr-only"> {recommended.name}</span>}
          </motion.p>
        </AnimatePresence>
      </div>

      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
        <Button
          asChild
          className="h-auto min-h-12 w-full rounded-sm border-none bg-ochre px-6 py-3 font-semibold text-forest-black hover:bg-ochre/90 sm:w-auto"
        >
          <Link
            to="/start"
            search={{
              pillar: pillarSlug,
              ...(count > 0 ? { symptoms: ticked } : {}),
              ...(recommended ? { offer: recommended.id } : {}),
            }}
            onClick={() =>
              track("engagement", {
                entityType: "general",
                entityId: `pillar-${pillarSlug}`,
                source: "symptom-check-cta",
                metadata: { symptoms: count, offer: recommended?.slug ?? "none" },
              })
            }
          >
            <span>{copy.cta}</span>
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
        <p className="text-xs leading-relaxed text-muted-foreground">{copy.note}</p>
      </div>
    </div>
  );
}
