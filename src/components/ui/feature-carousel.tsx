import * as React from "react";
import type { Transition } from "motion/react";
import { motion, AnimatePresence } from "motion/react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// ─── Public API types ────────────────────────────────────────────────────────

export type FeatureCarouselItem = {
  id: string;
  label: string;       // chip text
  description: string; // shown on the active card
  image: string;       // local imported asset
  imageAlt: string;    // localised
  icon?: LucideIcon;   // lucide-react
  tags?: string[];     // keyword chips on the card
  /** Opens the pillar page /approche/<slug> from the active card. */
  link?: { slug: string; label: string };
};

export type FeatureCarouselProps = {
  items: FeatureCarouselItem[];
  ariaLabel: string;
  autoPlayMs?: number;   // default 3000; 0 = off
  /** Short invitation shown under the tabs, e.g. "Click a skill to explore it". */
  hint?: string;
  onSelect?: (item: FeatureCarouselItem, index: number) => void;
  className?: string;
};

// ─── Constants & Helpers ─────────────────────────────────────────────────────

const ITEM_HEIGHT = 114; // px — slot spacing along the vertical bezel
const BEZEL_RADIUS = 4; // render 9 slots [-4..+4] so peripheral pillars loop under fade masks
const BEZEL_OFFSETS = Array.from(
  { length: BEZEL_RADIUS * 2 + 1 },
  (_, i) => i - BEZEL_RADIUS,
);

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

type CardStatus = "active" | "prev" | "next" | "hidden";

/** Signed distance (shortest way round) between a card and the active one. */
function getCardOffset(index: number, currentIndex: number, total: number): number {
  let d = index - currentIndex;
  if (d > total / 2) d -= total;
  if (d < -total / 2) d += total;
  return d;
}

function getCardStatus(d: number): CardStatus {
  if (d === 0) return "active";
  if (d === -1) return "prev";
  if (d === 1) return "next";
  return "hidden";
}

function getSlotVisuals(offset: number) {
  const abs = Math.abs(offset);
  const scale = offset === 0 ? 1.12 : Math.max(0.7, 1 - abs * 0.1);
  const opacity = offset === 0 ? 1 : Math.max(0, 1 - abs * 0.28);
  // Subtle cylindrical bezel tilt backward as items curve away from the active focal row
  const rotateX = Math.max(-52, Math.min(52, offset * -13));
  return { scale, opacity, rotateX };
}

// ─── Component ───────────────────────────────────────────────────────────────

export function FeatureCarousel({
  items,
  ariaLabel,
  autoPlayMs = 3000,
  hint,
  onSelect,
  className,
}: FeatureCarouselProps) {
  const total = items.length;

  // Track cumulative step + last delta so the virtual bezel drum always rolls continuously
  // in one direction without any item jumping back across the list on wrap-around.
  const [{ step, delta }, setWheel] = React.useState({ step: 0, delta: 1 });
  const [isChipHovered, setIsChipHovered] = React.useState(false);
  const [isCardHovered, setIsCardHovered] = React.useState(false);
  const [isFocused, setIsFocused] = React.useState(false);
  const [isInView, setIsInView] = React.useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState(false);
  // After a manual chip click, autoplay pauses for COOLDOWN_MS then resumes on its own.
  const [isCoolingDown, setIsCoolingDown] = React.useState(false);
  const cooldownTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const containerRef = React.useRef<HTMLDivElement>(null);

  const currentIndex = total > 0 ? mod(step, total) : 0;
  const activeItem = items[currentIndex];

  // Canonical unique ARIA tab window centered around offset 0 (no duplicate tab IDs)
  const minUniqueOffset = -Math.floor((total - 1) / 2);
  const maxUniqueOffset = Math.floor(total / 2);

  // ── Reduced motion ──────────────────────────────────────────────────────────
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // ── IntersectionObserver — pause when off-screen ────────────────────────────
  React.useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setIsInView(entry.isIntersecting);
      },
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Cleanup cooldown timer on unmount
  React.useEffect(() => {
    return () => {
      if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
    };
  }, []);

  // ── Autoplay ────────────────────────────────────────────────────────────────
  const COOLDOWN_MS = 7000; // after a click, wait this long, then autoplay restarts on its own

  const shouldPlay =
    autoPlayMs > 0 &&
    !isCoolingDown &&
    !prefersReducedMotion &&
    !isChipHovered &&
    !isCardHovered &&
    !isFocused &&
    isInView &&
    total > 1;

  React.useEffect(() => {
    if (!shouldPlay) return;
    const id = setInterval(() => {
      setWheel((prev) => ({ step: prev.step + 1, delta: 1 }));
    }, autoPlayMs);
    return () => clearInterval(id);
  }, [shouldPlay, autoPlayMs]);

  // ── Slot selection (rolls bezel by exact signed offset) ─────────────────────
  const selectByOffset = React.useCallback(
    (offsetDelta: number) => {
      if (total === 0) return;
      const targetIndex = mod(step + offsetDelta, total);
      if (offsetDelta !== 0) {
        setWheel((prev) => ({ step: prev.step + offsetDelta, delta: offsetDelta }));
      }
      // Pause autoplay briefly, then let it resume automatically
      setIsCoolingDown(true);
      if (cooldownTimerRef.current) clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = setTimeout(() => setIsCoolingDown(false), COOLDOWN_MS);
      const item = items[targetIndex];
      if (item) onSelect?.(item, targetIndex);
    },
    [items, onSelect, step, total, COOLDOWN_MS],
  );

  // ── Keyboard navigation on the bezel tablist ────────────────────────────────
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      selectByOffset(1);
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      selectByOffset(-1);
    }
  };

  // ── Motion transitions ──────────────────────────────────────────────────────
  const bezelTransition: Transition = prefersReducedMotion
    ? { duration: 0 }
    : { type: "spring", stiffness: 150, damping: 25, mass: 0.9 };

  const cardTransition: Transition = prefersReducedMotion
    ? { duration: 0 }
    : { type: "spring", stiffness: 160, damping: 24, mass: 0.9 };

  if (!items || total === 0 || !activeItem) return null;

  return (
    <div
      ref={containerRef}
      className={cn("w-full", className)}
      onFocus={() => setIsFocused(true)}
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node)) {
          setIsFocused(false);
        }
      }}
    >
      {/* ── Outer frame: split editorial block ── */}
      <div
        className={cn(
          "relative overflow-hidden rounded-sm border border-forest/15 bg-paper shadow-sm",
          "flex flex-col lg:flex-row",
          "lg:h-[700px]",
        )}
      >
        {/* ══════════════════════════════════════════════════════════════════════
            LEFT / TOP PANEL — Infinite centered rotative bezel (40% desktop)
        ══════════════════════════════════════════════════════════════════════ */}
        <div
          role="tablist"
          aria-label={ariaLabel}
          onKeyDown={handleKeyDown}
          onMouseEnter={() => setIsChipHovered(true)}
          onMouseLeave={() => setIsChipHovered(false)}
          className={cn(
            "relative z-30 flex items-center justify-center overflow-hidden select-none",
            "w-full h-[400px] lg:h-full lg:w-[42%]",
            "bg-forest",
          )}
        >
          {/* Top + bottom forest gradient masks so peripheral pillars dissolve smoothly */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-24 lg:h-32 z-40 bg-gradient-to-b from-forest via-forest/85 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-24 lg:h-32 z-40 bg-gradient-to-t from-forest via-forest/85 to-transparent"
          />

          {hint && (
            <p className="pointer-events-none absolute inset-x-0 bottom-4 z-50 text-center text-xs font-light tracking-wide text-paper/70 lg:bottom-6">
              {hint}
            </p>
          )}

          {/* Centered 3D perspective drum */}
          <div
            className="relative flex w-full h-full items-center justify-center px-6"
            style={{ perspective: "900px" }}
          >
            {BEZEL_OFFSETS.map((offset) => {
              const virtualIndex = step + offset;
              const itemIndex = mod(virtualIndex, total);
              const item = items[itemIndex]!;
              const isCenter = offset === 0;
              const isCanonicalTab = offset >= minUniqueOffset && offset <= maxUniqueOffset;
              const Icon = item.icon;

              const target = getSlotVisuals(offset);
              const entryOffset = offset + delta;
              const entry = getSlotVisuals(entryOffset);

              return (
                <motion.div
                  key={virtualIndex}
                  style={{ height: ITEM_HEIGHT }}
                  initial={
                    prefersReducedMotion
                      ? false
                      : {
                          y: entryOffset * ITEM_HEIGHT,
                          scale: entry.scale,
                          opacity: 0,
                          rotateX: entry.rotateX,
                        }
                  }
                  animate={{
                    y: offset * ITEM_HEIGHT,
                    scale: target.scale,
                    opacity: target.opacity,
                    rotateX: target.rotateX,
                  }}
                  transition={bezelTransition}
                  className={cn(
                    "absolute inset-x-0 flex items-center justify-center px-4",
                    isCenter ? "z-20" : "z-10",
                  )}
                >
                  <button
                    {...(isCanonicalTab
                      ? {
                          role: "tab",
                          id: `carousel-tab-${item.id}`,
                          "aria-selected": isCenter,
                          "aria-controls": `carousel-panel-${item.id}`,
                          tabIndex: isCenter ? 0 : -1,
                        }
                      : {
                          "aria-hidden": true,
                          tabIndex: -1,
                        })}
                    onClick={() => selectByOffset(offset)}
                    type="button"
                    className={cn(
                      "relative flex w-[min(88%,330px)] lg:w-[min(86%,350px)] items-center justify-center gap-3.5 overflow-hidden px-7 py-4 lg:px-8 lg:py-5 rounded-sm border",
                      "transition-[color,border-color,background-color,transform] duration-300 text-center cursor-pointer",
                      !isCenter && "hover:-translate-y-0.5 hover:bg-forest-black/40",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint focus-visible:ring-offset-2 focus-visible:ring-offset-forest",
                      isCenter
                        ? "bg-paper text-forest border-paper shadow-lg font-medium"
                        : "bg-forest-black/20 text-paper/75 border-paper/15 hover:border-paper/45 hover:text-paper",
                    )}
                  >
                    {Icon && (
                      <Icon
                        className={cn(
                          "size-5 lg:size-6 shrink-0 transition-colors duration-300",
                          isCenter ? "text-forest" : "text-mint/70",
                        )}
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-base lg:text-lg tracking-wide whitespace-nowrap font-sans">
                      {item.label}
                    </span>
                  </button>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════
            RIGHT / BOTTOM PANEL — Light surface with centered stacked cards (60%)
        ══════════════════════════════════════════════════════════════════════ */}
        <div
          className={cn(
            "flex-1 relative flex flex-col items-center justify-center",
            "pt-12 pb-10 md:pt-14 md:pb-12 lg:py-10 px-6 md:px-12 lg:px-10",
            "overflow-hidden",
            "border-t border-forest/15 lg:border-t-0 lg:border-l lg:border-forest/15",
            "bg-paper text-forest",
          )}
          onMouseEnter={() => setIsCardHovered(true)}
          onMouseLeave={() => setIsCardHovered(false)}
        >
          {/* Centered counter above the card */}
          <div className="mb-5 flex items-center justify-center gap-2 z-30">
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-forest font-medium">
              {String(currentIndex + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
            </span>
            <span className="font-mono text-xs text-forest/30" aria-hidden="true">
              ·
            </span>
            <span className="text-xs uppercase tracking-[0.14em] text-forest/70 font-sans">
              {activeItem.label}
            </span>
          </div>

          {/* Centered card stack */}
          <div className="relative w-full max-w-[300px] lg:max-w-[330px] aspect-[3/4] flex items-center justify-center">
            {items.map((item, index) => {
              const cardOffset = getCardOffset(index, currentIndex, total);
              const status = getCardStatus(cardOffset);
              const isActive = status === "active";
              const isPrev = status === "prev";
              const isNext = status === "next";
              const isVisible = isActive || isPrev || isNext;

              return (
                <motion.div
                  key={item.id}
                  role="tabpanel"
                  id={`carousel-panel-${item.id}`}
                  aria-labelledby={`carousel-tab-${item.id}`}
                  aria-hidden={!isActive}
                  initial={false}
                  animate={{
                    // Cards that are two or more steps away wait on the side they will enter from,
                    // so they never slide across the active card.
                    x: isActive ? 0 : isPrev ? -88 : isNext ? 88 : cardOffset < 0 ? -132 : 132,
                    scale: isActive ? 1 : isPrev || isNext ? 0.86 : 0.72,
                    opacity: isActive ? 1 : isPrev || isNext ? 0.42 : 0,
                    rotate: isPrev ? -3 : isNext ? 3 : 0,
                    zIndex: isActive ? 20 : isPrev || isNext ? 10 : 0,
                  }}
                  transition={cardTransition}
                  className={cn(
                    "absolute inset-0 rounded-sm overflow-hidden origin-center",
                    isActive
                      ? "shadow-2xl ring-1 ring-forest/15"
                      : "shadow-md ring-1 ring-forest/10",
                  )}
                  style={{ pointerEvents: isActive ? "auto" : "none" }}
                  {...(!isVisible ? { inert: true } : {})}
                >
                  <img
                    src={item.image}
                    alt={isActive ? item.imageAlt : ""}
                    loading="lazy"
                    className={cn(
                      "w-full h-full object-cover object-center transition-[filter] duration-700",
                      isActive ? "grayscale-0" : "grayscale contrast-90 brightness-105",
                    )}
                  />

                  {/* The whole active card opens its pillar page. The text overlay below lets clicks
                      through, so this link receives them. */}
                  {isActive && item.link && (
                    <Link
                      to="/approche/$slug"
                      params={{ slug: item.link.slug }}
                      aria-label={`${item.label}: ${item.link.label}`}
                      className="absolute inset-0 z-10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mint"
                    />
                  )}

                  {/* Dark bottom scrim + text overlay — only on active card */}
                  <AnimatePresence>
                    {isActive && (
                      <motion.div
                        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: 8, transition: { duration: 0.2 } }
                        }
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : { duration: 0.45, delay: 0.12, ease: [0.22, 1, 0.36, 1] }
                        }
                        className="absolute inset-x-0 bottom-0 pt-28 pb-6 px-6 bg-gradient-to-t from-forest-black/95 via-forest-black/65 to-transparent flex flex-col justify-end pointer-events-none"
                      >
                        {item.tags && item.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mb-2.5">
                            {item.tags.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className="rounded-sm border border-mint/35 bg-forest-black/80 backdrop-blur-sm px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-mint"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}

                        <h3 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-paper">
                          {item.label}
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-paper/85 font-light">
                          {item.description}
                        </p>
                        {item.link && (
                          <span
                            aria-hidden="true"
                            className="mt-4 inline-flex w-fit items-center gap-2 text-sm font-medium text-mint"
                          >
                            {item.link.label}
                            <ArrowUpRight className="size-4" />
                          </span>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
