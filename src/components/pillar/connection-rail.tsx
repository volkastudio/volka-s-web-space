import { Link } from "@tanstack/react-router";
import { motion, useInView, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRef } from "react";

import { easeVolkaOut } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type RailItem = { slug: string; index: string; name: string };
export type RailLink = { slug: string; name: string; text: string };

type ConnectionRailProps = {
  items: RailItem[];
  activeSlug: string;
  upstream: RailLink | null;
  downstream: RailLink | null;
  labels: { here: string; before: string; next: string };
};

/**
 * The five pillars on one line. The line draws itself when it comes into view, the current pillar
 * pulses once in a while, and below it the page says what this pillar depends on and what comes
 * after it. Vertical on phones, horizontal from tablet up.
 */
export function ConnectionRail({
  items,
  activeSlug,
  upstream,
  downstream,
  labels,
}: ConnectionRailProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const inView = useInView(ref, { once: true, margin: "0px 0px -15% 0px" });
  const draw = reduce ? { duration: 0 } : { duration: 1.4, ease: easeVolkaOut };

  return (
    <div ref={ref}>
      <div className="relative">
        {/* Lines */}
        <motion.span
          aria-hidden="true"
          className="absolute bottom-2 left-[6px] top-2 w-px origin-top bg-foreground/25 md:hidden"
          initial={reduce ? false : { scaleY: 0 }}
          animate={inView ? { scaleY: 1 } : {}}
          transition={draw}
        />
        <motion.span
          aria-hidden="true"
          className="absolute left-[10%] right-[10%] top-[6px] hidden h-px origin-left bg-foreground/25 md:block"
          initial={reduce ? false : { scaleX: 0 }}
          animate={inView ? { scaleX: 1 } : {}}
          transition={draw}
        />

        <ol className="relative grid gap-7 md:grid-cols-5 md:gap-4">
          {items.map((item) => {
            const active = item.slug === activeSlug;
            return (
              <li
                key={item.slug}
                className="flex items-start gap-5 md:flex-col md:items-center md:gap-5 md:text-center"
                {...(active ? { "aria-current": "step" as const } : {})}
              >
                <span className="relative mt-0.5 flex size-3.5 shrink-0 items-center justify-center">
                  {active && !reduce && (
                    <motion.span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-gold"
                      animate={{ scale: [1, 2.8], opacity: [0.5, 0] }}
                      transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.2, ease: "easeOut" }}
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative size-3.5 rounded-full border transition-colors duration-300",
                      active ? "border-gold bg-gold" : "border-foreground/40 bg-background",
                    )}
                  />
                </span>

                <div className="min-w-0">
                  <p className="font-display text-sm text-muted-foreground">{item.index}</p>
                  {active ? (
                    <>
                      <p className="font-display text-2xl font-medium text-primary">{item.name}</p>
                      <p className="mt-0.5 text-sm font-medium text-gold-ink">{labels.here}</p>
                    </>
                  ) : (
                    <Link
                      to="/approche/$slug"
                      params={{ slug: item.slug }}
                      className="link-underline font-display text-2xl text-primary/80 transition-colors hover:text-primary"
                    >
                      {item.name}
                    </Link>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* What comes before and after */}
      <div className="mt-14 grid gap-5 md:mt-16 md:grid-cols-2 md:gap-6">
        {upstream && (
          <Link
            to="/approche/$slug"
            params={{ slug: upstream.slug }}
            className={cn(
              "group block rounded-sm bg-ivory p-6 transition-colors duration-300 hover:bg-muted md:p-8",
              !downstream && "md:col-span-2",
            )}
          >
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <ArrowLeft
                className="size-4 transition-transform duration-300 group-hover:-translate-x-1"
                aria-hidden="true"
              />
              {labels.before} · {upstream.name}
            </p>
            <p className="mt-3 font-display text-2xl font-light leading-snug text-primary md:text-3xl">
              {upstream.text}
            </p>
          </Link>
        )}
        {downstream && (
          <Link
            to="/approche/$slug"
            params={{ slug: downstream.slug }}
            className={cn(
              "group block rounded-sm bg-forest p-6 text-paper transition-colors duration-300 hover:bg-[oklch(0.33_0.06_172.6)] md:p-8",
              !upstream && "md:col-span-2",
            )}
          >
            <p className="flex items-center gap-2 text-sm text-mint">
              {labels.next} · {downstream.name}
              <ArrowRight
                className="size-4 transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </p>
            <p className="mt-3 font-display text-2xl font-light leading-snug md:text-3xl">
              {downstream.text}
            </p>
          </Link>
        )}
      </div>
    </div>
  );
}
