// CSV import of product pages: parsing (shared by the browser and the server) and the mapping of one
// CSV line to the product fields. One line = one product. Lists use "|" between items and "::" between
// the two parts of an item, so the whole page can live in a spreadsheet.

import { PAGE_ICONS, type PageIcon } from "./sales-config";

export const CSV_COLUMNS = [
  "slug",
  "title",
  "headline",
  "description",
  "status",
  "checkout_url",
  "price",
  "compare_price",
  "currency",
  "downloads",
  "hero_style",
  "cover_image",
  "scene_image",
  "badge",
  "format_badge",
  "cta_label",
  "highlights",
  "trust",
  "features",
  "benefits",
  "details",
  "testimonials",
  "previews",
  "faq",
  "guarantee",
  "payment_note",
  "secondary_label",
  "contents_title",
  "trigger_keyword",
  "capture_mode",
] as const;

export type CsvColumn = (typeof CSV_COLUMNS)[number];

/** Example line shown in the downloadable template. */
export const CSV_EXAMPLE_ROW: Record<CsvColumn, string> = {
  slug: "mon-guide",
  title: "Mon guide",
  headline: "Une phrase courte sur ce que le produit permet d'obtenir.",
  description: "Un paragraphe qui présente le produit.",
  status: "draft",
  checkout_url: "https://votre-boutique.mychariow.com/mon-guide/checkout",
  price: "29990",
  compare_price: "49990",
  currency: "XOF",
  downloads: "+40",
  hero_style: "card",
  cover_image: "",
  scene_image: "",
  badge: "Produit digital",
  format_badge: "Guide PDF · 6 modules",
  cta_label: "Acheter maintenant",
  highlights: "clock:Réponses à toute heure|bolt:Prêt en une journée|headset:Support inclus",
  trust: "lock:Paiement sécurisé|download:Accès immédiat",
  features: "La méthode en 6 modules|Les modèles à copier|La checklist de lancement",
  benefits: "Gagnez du temps::Moins de tâches répétitives.|Ne ratez plus un client::Une réponse à chaque message.",
  details: "Format::PDF|Langue::Français|Accès::Immédiat après paiement",
  testimonials: "",
  previews: "",
  faq: "Comment je reçois le produit ?::Par email, tout de suite après le paiement.",
  guarantee: "Accès immédiat après paiement.",
  payment_note: "Mobile Money, carte bancaire, Apple Pay et Google Pay selon votre pays.",
  secondary_label: "Voir le contenu",
  contents_title: "Ce que contient le kit",
  trigger_keyword: "GUIDE",
  capture_mode: "off",
};

/** Quotes a cell when needed. */
function csvCell(value: string): string {
  return /[",\n\r;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** The text of the template file: header line + one example line. Comma separated, UTF-8. */
export function buildCsvTemplate(): string {
  const header = CSV_COLUMNS.join(",");
  const row = CSV_COLUMNS.map((column) => csvCell(CSV_EXAMPLE_ROW[column])).join(",");
  return `${header}\n${row}\n`;
}

/**
 * Parses CSV text into one object per line, keyed by the header. Accepts "," or ";" as separator
 * (Excel in French writes ";"), quoted cells with line breaks, and a BOM. Header names are lower-cased.
 */
export function parseCsv(input: string): Record<string, string>[] {
  const text = input.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (quoted) {
      if (ch === '"') {
        if (text.charAt(i + 1) === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text.charAt(i + 1) === "\n") i++;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  const [headerRow, ...dataRows] = rows;
  if (!headerRow) return [];
  const headers = headerRow.map((h) => h.trim().toLowerCase());

  return dataRows
    .filter((cells) => cells.some((c) => c.trim() !== ""))
    .map((cells) => {
      const record: Record<string, string> = {};
      headers.forEach((header, index) => {
        if (header) record[header] = (cells[index] ?? "").trim();
      });
      return record;
    });
}

// ── One CSV line -> product fields ──

export interface ProductCsvPatch {
  slug: string;
  title?: string;
  headline?: string;
  description?: string;
  status?: "draft" | "published" | "archived";
  trigger_keyword?: string;
  cover_image?: string;
  features?: string[];
  faq?: { q: string; a: string }[];
  checkout_url?: string;
  cta_label?: string;
  capture_mode?: string;
  /** Raw overrides of the page content (resolved and validated later by resolvePageConfig). */
  page: Record<string, unknown>;
  /** Problems found in this line; the line is still imported with what was valid. */
  warnings: string[];
}

function list(cell: string | undefined): string[] {
  return (cell ?? "")
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
}

function pair(item: string): [string, string] {
  const at = item.indexOf("::");
  return at === -1 ? [item.trim(), ""] : [item.slice(0, at).trim(), item.slice(at + 2).trim()];
}

function iconItem(item: string): { icon: PageIcon; label: string } {
  const match = /^([a-z]+)\s*:\s*(.+)$/i.exec(item);
  const word = match?.[1]?.toLowerCase();
  if (match && word && (PAGE_ICONS as readonly string[]).includes(word)) {
    return { icon: word as PageIcon, label: (match[2] ?? "").trim() };
  }
  return { icon: "check", label: item };
}

export function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Turns one line into a patch. Empty cells are left out, so an update never erases existing content. */
export function mapCsvRow(row: Record<string, string>): ProductCsvPatch {
  const get = (key: CsvColumn): string => (row[key] ?? "").trim();
  const patch: ProductCsvPatch = { slug: normalizeSlug(get("slug")), page: {}, warnings: [] };

  if (get("title")) patch.title = get("title");
  if (get("headline")) patch.headline = get("headline");
  if (get("description")) patch.description = get("description");
  if (get("trigger_keyword")) patch.trigger_keyword = get("trigger_keyword");
  if (get("cover_image")) patch.cover_image = get("cover_image");
  if (get("checkout_url")) patch.checkout_url = get("checkout_url");
  if (get("cta_label")) patch.cta_label = get("cta_label");

  const status = get("status").toLowerCase();
  if (status) {
    if (status === "draft" || status === "published" || status === "archived") patch.status = status;
    else patch.warnings.push(`status « ${get("status")} » ignoré (draft, published ou archived)`);
  }

  const mode = get("capture_mode").toLowerCase();
  if (mode) {
    if (mode === "off" || mode === "optional" || mode === "required") patch.capture_mode = mode;
    else patch.warnings.push(`capture_mode « ${get("capture_mode")} » ignoré (off, optional ou required)`);
  }

  const heroStyle = get("hero_style").toLowerCase();
  if (heroStyle) {
    if (heroStyle === "card" || heroStyle === "photo") patch.page["hero_style"] = heroStyle;
    else patch.warnings.push(`hero_style « ${get("hero_style")} » ignoré (card ou photo)`);
  }

  // Plain text fields of the page
  const textFields = [
    "badge",
    "format_badge",
    "downloads",
    "currency",
    "price",
    "compare_price",
    "scene_image",
    "guarantee",
    "payment_note",
    "secondary_label",
    "contents_title",
  ] as const;
  for (const key of textFields) {
    if (get(key)) patch.page[key] = get(key);
  }

  // Lists
  const features = list(row["features"]);
  if (features.length > 0) patch.features = features;

  const faq = list(row["faq"])
    .map(pair)
    .filter(([q, a]) => q && a)
    .map(([q, a]) => ({ q, a }));
  if (faq.length > 0) patch.faq = faq;

  const highlights = list(row["highlights"]).map(iconItem);
  if (highlights.length > 0) patch.page["highlights"] = highlights.slice(0, 3);
  if (highlights.length > 3) patch.warnings.push("seuls les 3 premiers points forts sont gardés");

  const trust = list(row["trust"]).map(iconItem);
  if (trust.length > 0) patch.page["trust"] = trust.slice(0, 4);

  const benefits = list(row["benefits"])
    .map(pair)
    .filter(([title]) => title)
    .map(([title, text]) => ({ title, text }));
  if (benefits.length > 0) patch.page["benefits"] = benefits;

  const details = list(row["details"])
    .map(pair)
    .filter(([label, value]) => label && value)
    .map(([label, value]) => ({ label, value }));
  if (details.length > 0) patch.page["details"] = details;

  const testimonials = list(row["testimonials"])
    .map(pair)
    .filter(([quote]) => quote)
    .map(([quote, author]) => ({ quote, author }));
  if (testimonials.length > 0) patch.page["testimonials"] = testimonials;

  const previews = list(row["previews"]);
  if (previews.length > 0) patch.page["previews"] = previews.slice(0, 4);

  return patch;
}
