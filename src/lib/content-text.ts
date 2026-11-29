import type { Locale } from "@/i18n/types";

/** Text left over from drafting that must never reach a visitor or a screen reader. */
const DRAFT_TEXT = /(texte provisoire|[àa] confirmer|placeholder|lorem ipsum|\btodo\b|\btbd\b)/i;

/** True when text is drafting leftovers rather than real copy. */
export function isDraftText(text: string | null | undefined): boolean {
  return DRAFT_TEXT.test(text ?? "");
}

function squeeze(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

/**
 * Alt text that is safe to publish: trimmed, single-spaced, first letter capitalised.
 * Draft leftovers (e.g. "Texte provisoire, à confirmer…") are dropped in favour of `fallback`,
 * which should be a meaningful, already-localised label such as the post title.
 */
export function cleanAlt(alt: string | null | undefined, fallback: string | null | undefined = ""): string {
  const own = squeeze(alt);
  const text = own && !isDraftText(own) ? own : squeeze(fallback);
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
}

// ── Category labels ───────────────────────────────────────────────────────────

function normalize(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/** French label → English label. Add a line here whenever a new category appears in the back office. */
const TAGS_FR_TO_EN: Record<string, string> = {
  strategie: "Strategy",
  ingenierie: "Engineering",
  "afrique de l'ouest": "West Africa",
  automatisation: "Automation",
  ventes: "Sales",
  vente: "Sales",
  marque: "Brand",
  "reseaux sociaux": "Social media",
  publicite: "Advertising",
  croissance: "Growth",
  contenu: "Content",
  "site web": "Website",
};

/** Shows a category in the visitor's language. French is left exactly as written. */
export function localizeTag(tag: string, locale: Locale): string {
  const clean = squeeze(tag);
  if (locale !== "en") return clean;
  return TAGS_FR_TO_EN[normalize(clean)] ?? clean;
}

type PostLike = { title: string; tags: string[]; cover_alt?: string | null | undefined };

/** Applies the display clean-ups (categories, cover alt text) to a post or post summary. */
export function polishPost<T extends PostLike>(post: T, locale: Locale): T {
  const tags = Array.from(new Set((post.tags ?? []).map((tag) => localizeTag(tag, locale))));
  return { ...post, tags, cover_alt: cleanAlt(post.cover_alt, post.title) };
}
