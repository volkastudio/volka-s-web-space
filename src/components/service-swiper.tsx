import { Link } from "@tanstack/react-router";
import * as React from "react";

import { cn } from "@/lib/utils";

export type ServiceSwiperItem = {
  id: string;
  number: string;
  title: string;
  description: string;
  /** The business problem this skill solves, shown first on the card. */
  problem?: string | undefined;
  image: string;
  imageAlt: string;
  tags?: string[] | undefined;
  /** Pillar page slug: when set, the whole card opens /approche/<slug>. */
  slug?: string | undefined;
  /** Visible label of that link, e.g. "Découvrir ce pilier". */
  linkLabel?: string | undefined;
};

type ServiceSwiperProps = {
  items: ServiceSwiperItem[];
  ariaLabel: string;
  className?: string;
};

/**
 * Phone version of the skills section: cards the visitor swipes sideways.
 * The next card peeks in from the right, and the dots below show the position.
 * Pure CSS scroll-snap, so it stays smooth on low-end phones and needs no autoplay.
 */
export function ServiceSwiper({ items, ariaLabel, className }: ServiceSwiperProps) {
  const total = items.length;
  const trackRef = React.useRef<HTMLUListElement>(null);
  const frameRef = React.useRef(0);
  const [active, setActive] = React.useState(0);

  React.useEffect(() => {
    return () => cancelAnimationFrame(frameRef.current);
  }, []);

  const handleScroll = () => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const track = trackRef.current;
      const first = track?.children[0] as HTMLElement | undefined;
      if (!track || !first) return;

      // The last card cannot reach the left edge, so detect the end of the track directly.
      if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 4) {
        setActive(total - 1);
        return;
      }
      const second = track.children[1] as HTMLElement | undefined;
      const step = second ? second.offsetLeft - first.offsetLeft : first.offsetWidth;
      const index = Math.round(track.scrollLeft / Math.max(step, 1));
      setActive(Math.min(total - 1, Math.max(0, index)));
    });
  };

  const goTo = (index: number) => {
    const track = trackRef.current;
    const card = track?.children[index] as HTMLElement | undefined;
    if (!track || !card) return;
    const paddingLeft = parseFloat(getComputedStyle(track).paddingLeft) || 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left: card.offsetLeft - paddingLeft, behavior: reduce ? "auto" : "smooth" });
  };

  if (total === 0) return null;

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      className={cn("md:hidden", className)}
    >
      <ul
        ref={trackRef}
        onScroll={handleScroll}
        // Focusable so keyboard and switch users can scroll it with the arrow keys.
        tabIndex={0}
        className={cn(
          "relative -mx-5 flex snap-x snap-mandatory scroll-pl-5 gap-4 overflow-x-auto px-5 pb-3",
          "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest/40",
        )}
      >
        {items.map((item, index) => (
          <li
            key={item.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} / ${total}`}
            className="w-[82%] max-w-[340px] shrink-0 snap-start"
          >
            <article className="relative isolate aspect-[3/4] overflow-hidden rounded-sm bg-forest-black shadow-md ring-1 ring-forest/15">
              <img
                src={item.image}
                alt={item.imageAlt}
                loading="lazy"
                decoding="async"
                draggable={false}
                className="absolute inset-0 size-full object-cover"
              />

              {/* The whole card is one link to its pillar page (swiping sideways still scrolls). */}
              {item.slug && (
                <Link
                  to="/approche/$slug"
                  params={{ slug: item.slug }}
                  aria-label={`${item.title}${item.linkLabel ? `: ${item.linkLabel}` : ""}`}
                  className="absolute inset-0 z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mint"
                />
              )}

              {/* Scrim: dark enough under the text for AA contrast, clear above so the image still shows */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[66%] bg-gradient-to-t from-forest-black via-forest-black/80 to-transparent"
              />

              <div className="absolute inset-x-0 bottom-0 flex flex-col p-5">
                {/* The skill, then the question it answers, then one short explanation */}
                <p className="text-sm font-medium text-gold">{item.title}</p>

                <h3 className="mt-1.5 font-display text-[1.75rem] font-medium leading-[1.12] text-paper text-balance">
                  {item.problem ?? item.title}
                </h3>

                <p className="mt-3 line-clamp-3 text-sm font-light leading-relaxed text-paper/90">
                  {item.description}
                </p>

                {item.slug && item.linkLabel && (
                  <span
                    aria-hidden="true"
                    className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-mint"
                  >
                    {item.linkLabel} →
                  </span>
                )}
              </div>
            </article>
          </li>
        ))}
      </ul>

      {/* Position: counter + dots (each dot is a 44px-wide tap target) */}
      <div className="mt-3 flex items-center justify-between">
        <span className="font-mono text-xs tracking-[0.16em] text-primary" aria-hidden="true">
          {String(active + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
        </span>
        <div className="flex items-center">
          {items.map((item, index) => (
            <button
              key={item.id}
              type="button"
              onClick={() => goTo(index)}
              aria-label={`${index + 1} / ${total}: ${item.title}`}
              aria-current={index === active}
              className="flex h-11 w-8 items-center justify-center"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none",
                  index === active ? "w-6 bg-primary" : "w-1.5 bg-primary/25",
                )}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
