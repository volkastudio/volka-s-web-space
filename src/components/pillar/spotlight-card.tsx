import { motion, useReducedMotion } from "motion/react";
import { useRef, type PointerEvent, type ReactNode } from "react";

import { easeVolkaOut } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * A dark card lit by the pointer: a soft mint light follows the cursor inside the card, and the
 * card lifts a few pixels. On touch screens and for reduced motion it is a plain card.
 */
export function SpotlightCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || event.pointerType !== "mouse") return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--sx", `${event.clientX - rect.left}px`);
    el.style.setProperty("--sy", `${event.clientY - rect.top}px`);
  };

  return (
    <motion.div
      ref={ref}
      onPointerMove={onMove}
      transition={{ duration: 0.45, ease: easeVolkaOut }}
      {...(reduce ? {} : { whileHover: { y: -4 } })}
      className={cn("group relative overflow-hidden rounded-sm bg-forest-black/55 ring-1 ring-paper/10", className)}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100 motion-reduce:hidden"
        style={{
          background:
            "radial-gradient(380px circle at var(--sx, 50%) var(--sy, 50%), oklch(0.82 0.055 168.8 / 0.2), transparent 65%)",
        }}
      />
      <div className="relative h-full">{children}</div>
    </motion.div>
  );
}
