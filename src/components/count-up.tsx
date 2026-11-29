import { motion, useInView, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";

type CountUpProps = {
  /** Target number */
  to: number;
  /** Optional prefix (e.g. "€") */
  prefix?: string;
  /** Optional suffix (e.g. "+" or "k") */
  suffix?: string;
  /** Duration in seconds */
  duration?: number;
  className?: string;
};

/**
 * Renders the real target value in SSR HTML (for crawlers, no-JS visitors, and screen readers),
 * then animates smoothly up to `to` once mounted and scrolled into view.
 */
export function CountUp({
  to,
  prefix = "",
  suffix = "",
  duration = 1.8,
  className = "",
}: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const shouldReduce = useReducedMotion();
  const isInView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const [hasAnimated, setHasAnimated] = useState(false);

  const spring = useSpring(0, { duration: duration * 1000, bounce: 0 });
  const display = useTransform(spring, (v) => `${prefix}${Math.round(v)}${suffix}`);

  useEffect(() => {
    if (shouldReduce) {
      spring.set(to);
      return;
    }
    if (isInView && !hasAnimated) {
      setHasAnimated(true);
      spring.set(to);
    }
  }, [isInView, hasAnimated, to, spring, shouldReduce]);

  return (
    <span ref={ref} className={className}>
      <span className={hasAnimated && !shouldReduce ? "sr-only" : undefined}>
        {prefix}
        {to}
        {suffix}
      </span>
      {hasAnimated && !shouldReduce && <motion.span aria-hidden="true">{display}</motion.span>}
    </span>
  );
}
