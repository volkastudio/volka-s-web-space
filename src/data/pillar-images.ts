import type { PillarSlug } from "@/data/pillars";

/**
 * Pillar photographs live in `public/pillars/<pillar>-<slot>.<ext>`.
 * `scripts/optimize-pillar-images.mjs` converts them to WebP and switches this to "webp".
 */
const EXT = "png";

export type PillarImageSlot = "hero" | "situation" | "work";

export function pillarImage(slug: PillarSlug, slot: PillarImageSlot): string {
  return `/pillars/${slug}-${slot}.${EXT}`;
}
