import { motion, useInView, useReducedMotion } from "motion/react";
import { useRef } from "react";

import { easeVolkaOut } from "@/lib/motion";
import { cn } from "@/lib/utils";

type Action = { title: string; text?: string | undefined };

function ActionItem({
  action,
  reduce,
  size,
}: {
  action: Action;
  reduce: boolean;
  size: "lg" | "md";
}) {
  const ref = useRef<HTMLLIElement>(null);
  // "In focus" while the item crosses the middle band of the screen.
  const inFocus = useInView(ref, { margin: "-42% 0px -42% 0px" });
  const active = reduce || inFocus;

  return (
    <li ref={ref} className={size === "lg" ? "py-8 md:py-12" : "py-6 md:py-8"}>
      <div className="flex items-start gap-4">
        <motion.span
          aria-hidden="true"
          className={cn(
            "h-0.5 w-10 shrink-0 origin-left bg-gold",
            size === "lg" ? "mt-4 md:mt-6" : "mt-3 md:mt-4",
          )}
          initial={false}
          animate={{ scaleX: active ? 1 : 0.25 }}
          transition={{ duration: 0.6, ease: easeVolkaOut }}
        />
        {/* Only the title dims, so any small text below always stays fully readable. */}
        <motion.h3
          className={cn(
            "font-display font-light leading-tight text-primary",
            size === "lg" ? "text-3xl md:text-5xl" : "text-2xl md:text-3xl",
          )}
          initial={false}
          animate={{ opacity: active ? 1 : 0.5 }}
          transition={{ duration: 0.5, ease: easeVolkaOut }}
        >
          {action.title}
        </motion.h3>
      </div>
      {action.text && (
        <p className="mt-4 max-w-xl pl-14 text-base font-light leading-relaxed text-foreground/80 md:text-lg">
          {action.text}
        </p>
      )}
    </li>
  );
}

/**
 * A long list that lights up the item you are reading.
 * Used with a sticky heading beside it on large screens.
 * `size="md"` is for items whose title is a full sentence.
 */
export function ActionList({
  actions,
  size = "lg",
}: {
  actions: Action[];
  size?: "lg" | "md";
}) {
  const reduce = useReducedMotion() ?? false;
  return (
    <ol className="divide-y divide-border">
      {actions.map((action) => (
        <ActionItem key={action.title} action={action} reduce={reduce} size={size} />
      ))}
    </ol>
  );
}
