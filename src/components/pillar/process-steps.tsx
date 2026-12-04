import { motion, useInView, useReducedMotion } from "motion/react";
import { useRef } from "react";

import { easeVolkaOut } from "@/lib/motion";

type Step = { n: string; title: string; desc: string };

/**
 * A real sequence, so the numbers stay: a line draws itself when the steps come into view and each
 * step lands after the one before it. Vertical on phones, four columns from tablet up.
 */
export function ProcessSteps({ steps }: { steps: Step[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: "0px 0px -15% 0px" });
  const lineTransition = reduce ? { duration: 0 } : { duration: 1.4, ease: easeVolkaOut };

  return (
    <div ref={ref} className="relative">
      <motion.span
        aria-hidden="true"
        className="absolute bottom-6 left-6 top-6 w-px origin-top -translate-x-1/2 bg-foreground/20 md:hidden"
        initial={reduce ? false : { scaleY: 0 }}
        animate={inView ? { scaleY: 1 } : {}}
        transition={lineTransition}
      />
      <motion.span
        aria-hidden="true"
        className="absolute left-6 right-[calc(25%-1.5rem)] top-6 hidden h-px origin-left bg-foreground/20 md:block"
        initial={reduce ? false : { scaleX: 0 }}
        animate={inView ? { scaleX: 1 } : {}}
        transition={lineTransition}
      />

      <ol className="relative grid gap-10 md:grid-cols-4 md:gap-6">
        {steps.map((step, i) => {
          const delay = reduce ? 0 : i * 0.22;
          return (
            <li key={step.n} className="relative flex gap-5 md:flex-col md:gap-6">
              <motion.span
                className="motion-safe-hidden relative z-10 flex size-12 shrink-0 items-center justify-center rounded-full bg-forest font-display text-lg text-paper"
                initial={reduce ? false : { scale: 0, opacity: 0 }}
                animate={inView ? { scale: 1, opacity: 1 } : {}}
                transition={{ duration: 0.6, delay, ease: easeVolkaOut }}
              >
                {step.n}
              </motion.span>
              <motion.div
                className="motion-safe-hidden min-w-0 pt-1 md:pt-0"
                initial={reduce ? false : { opacity: 0, y: 16 }}
                animate={inView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.7, delay: delay + 0.12, ease: easeVolkaOut }}
              >
                <h3 className="font-display text-2xl font-medium text-primary">{step.title}</h3>
                <p className="mt-2 text-base font-light leading-relaxed text-foreground/80">
                  {step.desc}
                </p>
              </motion.div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
