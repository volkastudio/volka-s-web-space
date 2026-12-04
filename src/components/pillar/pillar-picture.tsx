import { Reveal } from "@/components/reveal";
import { cn } from "@/lib/utils";

type PillarPictureProps = {
  src: string;
  /** Aspect ratio and width of the frame, e.g. "aspect-[3/2]". */
  frameClassName?: string | undefined;
  className?: string | undefined;
};

/**
 * A photograph that sits beside a section's text. Decorative (the text next to it says the same
 * thing), cropped to its frame, revealed once when it scrolls into view.
 */
export function PillarPicture({ src, frameClassName, className }: PillarPictureProps) {
  return (
    <Reveal delay={250} className={cn("mt-8", className)}>
      <div className={cn("relative overflow-hidden bg-forest ring-1 ring-primary/10", frameClassName)}>
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          className="absolute inset-0 size-full object-cover"
        />
      </div>
    </Reveal>
  );
}
