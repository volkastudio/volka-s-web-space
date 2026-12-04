import type { ReactNode } from "react";

import { AsciiPicture } from "@/components/pillar/ascii-picture";
import { Reveal } from "@/components/reveal";
import { SplitHeading } from "@/components/split-heading";
import { cn } from "@/lib/utils";

type SituationSectionProps = {
  title: string;
  lede: string;
  image: string;
  /** "ascii" redraws the photograph as a field of dots (test). */
  imageStyle?: "photo" | "ascii" | undefined;
  children: ReactNode;
};

const h2 = "font-display font-light tracking-tight";

/**
 * The "Do you recognise this?" section: a wide picture across the page, the title on a solid
 * panel that overlaps its lower edge, and the symptom check (children) beside the panel.
 * Text never sits directly on the picture. The panel stays in view while the check scrolls.
 */
export function SituationSection({ title, lede, image, imageStyle = "photo", children }: SituationSectionProps) {
  const ascii = imageStyle === "ascii";
  return (
    <section className="bg-background pb-20 md:pb-28">
      <Reveal distance={0}>
        <div
          className={cn(
            "relative aspect-[4/3] w-full overflow-hidden md:aspect-[21/9]",
            ascii ? "bg-forest-black" : "bg-forest",
          )}
        >
          {ascii ? (
            <AsciiPicture src={image} />
          ) : (
            <img
              src={image}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
              className="absolute inset-0 size-full object-cover"
            />
          )}
        </div>
      </Reveal>
      <div className="mx-auto -mt-12 grid max-w-7xl gap-10 px-5 md:-mt-24 md:px-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16 lg:px-14">
        <div
          className={cn(
            "relative self-start bg-forest-black p-7 text-paper md:p-10 lg:sticky lg:top-28",
            ascii && "ring-1 ring-paper/15",
          )}
        >
          <SplitHeading as="h2" className={cn(h2, "text-3xl leading-[1.08] text-paper md:text-5xl")}>
            {title}
          </SplitHeading>
          <p className="mt-5 max-w-xl text-base font-light leading-relaxed text-paper/80 md:text-lg">
            {lede}
          </p>
        </div>
        <Reveal delay={100} className="lg:pt-28">
          {children}
        </Reveal>
      </div>
    </section>
  );
}
