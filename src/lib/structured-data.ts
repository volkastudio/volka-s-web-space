/**
 * Schema.org JSON-LD for search engines and answer engines.
 *
 * Pure functions: each returns a plain object, `ldScript` turns it into the `scripts` entry a
 * route's `head` expects. Every URL is absolute and in the language of the page (/en for English).
 */
import type { Locale } from "@/i18n/types";
import { absoluteUrl, localizedUrl } from "@/lib/seo";

/** The studio's official profiles, used as `sameAs` on the organisation. */
export const STUDIO_SAME_AS = [
  "https://www.instagram.com/volkastudio",
  "https://linkedin.com/company/volkastudio",
  "https://x.com/volkastudio",
  "https://www.tiktok.com/@volkastudio",
  "https://www.youtube.com/@volkastudio",
];

export const STUDIO_LOGO = absoluteUrl("/volka-icon-dark.png");

/** The `scripts` entry of a route head. `<` is escaped so content can never close the tag. */
export function ldScript(data: Record<string, unknown>) {
  return {
    type: "application/ld+json",
    children: JSON.stringify(data).replace(/</g, "\\u003c"),
  };
}

export function publisherLd() {
  return {
    "@type": "Organization",
    name: "Volka Studio",
    url: absoluteUrl("/"),
    logo: { "@type": "ImageObject", url: STUDIO_LOGO },
    sameAs: STUDIO_SAME_AS,
  };
}

export function breadcrumbLd(items: { name: string; path: string }[], locale: Locale) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: localizedUrl(item.path, locale),
    })),
  };
}

type ArticleInput = {
  slug: string;
  title: string;
  excerpt: string;
  cover_image?: string | undefined;
  published_at?: string | null | undefined;
  created_at?: string | undefined;
  updated_at?: string | undefined;
};

export function articleLd(post: ArticleInput, locale: Locale) {
  const url = localizedUrl(`/journal/${post.slug}`, locale);
  const published = post.published_at || post.created_at;
  const modified = post.updated_at || published;
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    headline: post.title.slice(0, 110),
    description: post.excerpt,
    inLanguage: locale,
    url,
    ...(post.cover_image ? { image: [post.cover_image] } : {}),
    ...(published ? { datePublished: published } : {}),
    ...(modified ? { dateModified: modified } : {}),
    author: { "@type": "Organization", name: "Volka Studio", url: absoluteUrl("/") },
    publisher: publisherLd(),
  };
}

/** Removes the markdown marks that would show as noise in an answer. */
function plain(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Finds the "FAQ" section of an article written in markdown and returns its question/answer pairs.
 * A question is a heading (### Question ?) inside a section titled FAQ / Questions fréquentes; its
 * answer is the text below it. Returns [] when the article has no such section, so no FAQ schema is
 * emitted for it (a FAQ that is not on the page would break Google's rules).
 */
export function faqFromMarkdown(markdown: string): { q: string; a: string }[] {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) =>
    /^#{2,3}\s*(faq|f\.a\.q|questions?\s+fr[ée]quentes?|foire aux questions|frequently asked questions)\b/i.test(
      line.trim(),
    ),
  );
  if (start === -1) return [];
  const sectionLevel = (lines[start]!.match(/^#+/) ?? ["##"])[0].length;

  const pairs: { q: string; a: string }[] = [];
  let question: string | null = null;
  let answer: string[] = [];
  const flush = () => {
    if (question && answer.join(" ").trim()) pairs.push({ q: question, a: plain(answer.join(" ")) });
    question = null;
    answer = [];
  };

  for (const raw of lines.slice(start + 1)) {
    const line = raw.trim();
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const level = heading[1]!.length;
      if (level <= sectionLevel) break; // next section: the FAQ is over
      flush();
      question = plain(heading[2]!);
      continue;
    }
    // Bold-question style: **Question ?** on its own line.
    const bold = line.match(/^\*\*(.+\?)\*\*$/);
    if (bold) {
      flush();
      question = plain(bold[1]!);
      continue;
    }
    if (question && line) answer.push(line);
  }
  flush();
  return pairs.filter((p) => p.q && p.a).slice(0, 12);
}

export function faqLd(pairs: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: pairs.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

type CaseInput = {
  slug: string;
  client: string;
  tagline: string;
  summary: string;
  discipline: string;
  year: string;
  image?: string | undefined;
};

export function caseStudyLd(study: CaseInput, locale: Locale) {
  const url = localizedUrl(`/cases/${study.slug}`, locale);
  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    "@id": url,
    url,
    name: `${study.client} — ${study.tagline}`,
    description: study.summary,
    inLanguage: locale,
    genre: study.discipline,
    ...(study.year ? { dateCreated: study.year } : {}),
    ...(study.image ? { image: study.image } : {}),
    creator: { "@type": "Organization", name: "Volka Studio", url: absoluteUrl("/") },
  };
}
