import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { resolveCaseStudy, type CaseStudyRecord } from "./case-study-schema";
import { resolvePost, type PostRecord } from "./post-schema";

const frCase = {
  tagline: "Concept e-commerce de plantes d'intérieur",
  discipline: "E-commerce",
  sector: "Plantes",
  imageAlt: "Couverture",
  summary: "Résumé FR",
  context: "Contexte FR",
  challenge: "Défi FR",
  execution: "Exécution FR",
  services: ["Stratégie"],
  deliverables: ["Site"],
  results: [{ value: "1", label: "Un" }],
};

const caseRecord = {
  id: "1",
  slug: "petal-power",
  kind: "concept",
  status: "published",
  sort_order: 0,
  featured: false,
  client: "Petal Power",
  year: "2026",
  location: "Cotonou",
  offer: null,
  cover_path: null,
  gallery: [],
  translations: {
    fr: frCase,
    // Partial English: the tagline is translated, the rest is not.
    en: { tagline: "Indoor plant e-commerce concept", context: "English context" },
  },
  published_at: null,
  created_at: "",
  updated_at: "",
} as unknown as CaseStudyRecord;

describe("Language of detail pages follows the address", () => {
  it("returns English fields for /en and falls back to French field by field", () => {
    const en = resolveCaseStudy(caseRecord, "en");
    const fr = resolveCaseStudy(caseRecord, "fr");

    expect(en.tagline).toBe("Indoor plant e-commerce concept");
    expect(en.tagline).not.toBe(fr.tagline);
    expect(en.context).toBe("English context");
    // Missing English field: only that field falls back to French.
    expect(en.challenge).toBe("Défi FR");
    expect(fr.tagline).toBe("Concept e-commerce de plantes d'intérieur");
  });

  it("resolves articles the same way", () => {
    const record = {
      id: "p",
      slug: "article",
      status: "published",
      published_at: null,
      cover_path: null,
      tags: [],
      reading_time_minutes: 4,
      social_links: {},
      translations: {
        fr: { title: "Titre", excerpt: "Extrait", body_md: "Corps" },
        en: { title: "Title", excerpt: "Excerpt" },
      },
      created_at: "",
      updated_at: "",
    } as unknown as PostRecord;

    const en = resolvePost(record, "en");
    expect(en.title).toBe("Title");
    expect(en.body_md).toBe("Corps");
    expect(resolvePost(record, "fr").title).toBe("Titre");
  });

  it("passes the locale of the address to every public list and detail loader", () => {
    const routes = [
      "../routes/index.tsx",
      "../routes/cases.index.tsx",
      "../routes/cases.$slug.tsx",
      "../routes/journal.index.tsx",
      "../routes/journal.$slug.tsx",
    ];
    for (const file of routes) {
      const src = fs.readFileSync(path.resolve(__dirname, file), "utf-8");
      expect(src, file).toContain("context.urlLocale");
    }
  });
});
