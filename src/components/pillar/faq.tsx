import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Plus } from "lucide-react";
import { useId, useState } from "react";

import { easeVolkaOut } from "@/lib/motion";

type FaqItem = { q: string; a: string };

/** Questions that open one at a time. Real buttons, so keyboard and screen readers work. */
export function Faq({ items }: { items: FaqItem[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const baseId = useId();
  const reduce = useReducedMotion();

  return (
    <div className="divide-y divide-border border-y border-border">
      {items.map((item, i) => {
        const isOpen = open === i;
        const buttonId = `${baseId}-q${i}`;
        const panelId = `${baseId}-a${i}`;
        return (
          <div key={item.q}>
            <h3>
              <button
                type="button"
                id={buttonId}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen(isOpen ? null : i)}
                className="group flex w-full items-center justify-between gap-6 py-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:py-6"
              >
                <span className="font-display text-xl font-medium text-primary transition-colors group-hover:text-gold-ink md:text-2xl">
                  {item.q}
                </span>
                <motion.span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-ivory text-primary"
                  animate={{ rotate: isOpen ? 45 : 0 }}
                  transition={reduce ? { duration: 0 } : { duration: 0.35, ease: easeVolkaOut }}
                >
                  <Plus className="size-4" />
                </motion.span>
              </button>
            </h3>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  initial={reduce ? false : { height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={reduce ? { duration: 0 } : { duration: 0.45, ease: easeVolkaOut }}
                  className="overflow-hidden"
                >
                  <p className="max-w-3xl pb-6 pr-10 text-base font-light leading-relaxed text-foreground/85 md:text-lg">
                    {item.a}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
