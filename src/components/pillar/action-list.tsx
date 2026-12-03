import { motion, useInView, useReducedMotion } from "motion/react";
import { useRef } from "react";

import { easeVolkaOut } from "@/lib/motion";

type Action = { title: string; text: string };

function ActionItem({ action, reduce }: { action: Action; reduce: boolean }) {
  const ref = useRef<HTMLLIElement>(null);
  // "In focus" while the item crosses the middle band of the screen.
  const inFocus = useInView(ref, { margin: "-42% 0px -42% 0px" });
  const active = reduce || inFocus;

  return (
    <li ref={ref} className="py-8 md:py-12">
      <div className="flex items-center gap-4">
        <motion.span
          aria-hidden="true"
          className="h-0.5 w-10 shrink-0 origin-left bg-gold"
          initial={false}
          animate={{ scaleX: active ? 1 : 0.25 }}
          transition={{ duration: 0.6, ease: easeVolkaOut }}
        />
        {/* Only the large title dims, so the small text always stays fully readable. */}
        <motion.h3
          className="font-display text-3xl font-light leading-tight text-primary md:text-5xl"
          initial={false}
          animate={{ opacity: active ? 1 : 0.5 }}
          transition={{ duration: 0.5, ease: easeVolkaOut }}
        >
          {action.title}
        </motion.h3>
      </div>
      <p className="mt-4 max-w-xl pl-14 text-base font-light leading-relaxed text-foreground/80 md:text-lg">
        {action.text}
      </p>
    </li>
  );
}

/**
 * The actions Volka takes, as a long list that lights up the item you are reading.
 * Used with a sticky heading beside it on large screens.
 */
export function ActionList({ actions }: { actions: Action[] }) {
  const reduce = useReducedMotion() ?? false;
  return (
    <ol className="divide-y divide-border">
      {actions.map((action) => (
        <ActionItem key={action.title} action={action} reduce={reduce} />
      ))}
    </ol>
  );
}
