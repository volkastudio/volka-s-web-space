import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type ProductTab = { id: string; label: string; content: ReactNode };

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Tabs for the product details (Contenu / Avantages / Détails).
 * Real tab semantics: arrow keys, Home and End move between tabs. One tab only = no tab bar.
 */
export function ProductTabs({ tabs }: { tabs: ProductTab[] }) {
  const reduce = useReducedMotion();
  const uid = useId();
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});

  const first = tabs[0];
  if (!first) return null;
  if (tabs.length === 1) return <div>{first.content}</div>;

  const current = tabs.find((tab) => tab.id === active) ?? first;

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    const target = tabs[next];
    if (!target) return;
    setActive(target.id);
    buttons.current[target.id]?.focus();
  };

  return (
    <div>
      <div
        role="tablist"
        className="-mx-1 flex gap-6 overflow-x-auto border-b border-primary/15 px-1 md:gap-8"
      >
        {tabs.map((tab, i) => {
          const on = tab.id === current.id;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                buttons.current[tab.id] = node;
              }}
              type="button"
              role="tab"
              id={`${uid}-tab-${tab.id}`}
              aria-selected={on}
              aria-controls={`${uid}-panel-${tab.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(tab.id)}
              onKeyDown={(event) => onKeyDown(event, i)}
              className={cn(
                "relative min-h-11 shrink-0 pb-3 pt-2 text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                on ? "font-medium text-primary" : "text-muted-foreground hover:text-primary",
              )}
            >
              {tab.label}
              {on && (
                <motion.span
                  layoutId={`${uid}-indicator`}
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-px h-0.5 bg-terracotta"
                  transition={reduce ? { duration: 0 } : { duration: 0.35, ease: EASE }}
                />
              )}
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={current.id}
          role="tabpanel"
          id={`${uid}-panel-${current.id}`}
          aria-labelledby={`${uid}-tab-${current.id}`}
          className="pt-8 md:pt-10"
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={reduce ? { duration: 0 } : { duration: 0.3, ease: EASE }}
        >
          {current.content}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
