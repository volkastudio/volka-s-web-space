// Shared (client + server) configuration of a product page: its editable texts, price, highlights
// and the optional email step. Everything here is editable per page from the back office
// (Ventes → Éditeur) and stored as JSON in digital_products.page_config, so adding a field never
// needs a database migration.

export type CaptureMode = "off" | "optional" | "required";

/** Icons the back office can pick from for highlights and reassurance lines. */
export const PAGE_ICONS = [
  "chart",
  "bolt",
  "gem",
  "shield",
  "clock",
  "book",
  "users",
  "star",
  "check",
  "headset",
  "lock",
  "download",
] as const;
export type PageIcon = (typeof PAGE_ICONS)[number];

export interface PageItem {
  icon: PageIcon;
  label: string;
}
export interface PageBenefit {
  title: string;
  text: string;
}
export interface PageTestimonial {
  quote: string;
  author: string;
}
export interface PageDetail {
  label: string;
  value: string;
}

/** What the product page shows around the product itself. */
export interface ProductPageContent {
  /** Small label above the title, e.g. "Produit digital". */
  badge: string;
  /** Small card on the product picture, e.g. "Guide PDF · 38 pages". Empty = no card. */
  format_badge: string;
  /** Price in `currency` (a number, so the Meta Pixel gets a real value). Null = no price shown. */
  price: number | null;
  /** Crossed-out earlier price. Only shown when higher than `price`. */
  compare_price: number | null;
  /** ISO code: XOF, EUR, USD... XOF/XAF are written "FCFA". */
  currency: string;
  /**
   * Exact prices shown to visitors from Europe (EUR) and North America (USD), as charged by the checkout.
   * Null = not set: the page then shows an approximate conversion of `price` (written with "≈").
   */
  price_eur: number | null;
  compare_price_eur: number | null;
  price_usd: number | null;
  compare_price_usd: number | null;
  /** Up to three short selling points next to the title (icon + label). */
  highlights: PageItem[];
  /** Reassurance line under the hero (secure payment, instant access...). */
  trust: PageItem[];
  /** Link under the main button; scrolls to the content section. */
  secondary_label: string;
  /** Small line under the button about payment methods. Empty = hidden. */
  payment_note: string;
  /** Optional guarantee sentence under the button. Empty = hidden. */
  guarantee: string;
  /** Pictures of the inside (pages of the guide, screens of the tool). Up to 4. Empty = no strip. */
  previews: string[];
  /** Real customer quotes. Up to 3. Empty = no section. Never invent them. */
  testimonials: PageTestimonial[];
  /** Social proof next to the title, e.g. "+40" or "127". Shown as "+40 téléchargements". Empty = hidden. */
  downloads: string;
  /**
   * Look of the top of the page.
   * "card": coloured background, white card holding the 3D product picture (cover_image).
   * "photo": a full-bleed scene (scene_image) with a dark panel carrying the text.
   */
  hero_style: "card" | "photo";
  /** Full-bleed scene used by the "photo" style (4:5, product set in a scene). Empty = the cover is used. */
  scene_image: string;
  /** Heading of the "Contenu" tab. */
  contents_title: string;
  /** "Avantages" tab. Empty = tab hidden. */
  benefits: PageBenefit[];
  /** "Détails" tab (format, language, updates...). Empty = tab hidden. */
  details: PageDetail[];
}

/**
 * Free product (lead magnet): no payment, the visitor leaves an email and gets the file.
 * `file_url` is never sent to the public page: the server hands it out after the email is entered.
 */
export interface FreeOfferConfig {
  enabled: boolean;
  /** Link to the file (PDF, Drive, Dropbox...) or the uploaded file's URL. */
  file_url: string;
  /** Label of the download button, e.g. "Télécharger le guide". */
  file_label: string;
  /** Subject of the email that carries the link. Empty = "Votre document : <titre>". */
  email_subject: string;
  /** Short text above the link in the email. Empty = a default sentence. */
  email_message: string;
  /** Title of the confirmation shown after the form. */
  success_title: string;
  /** Text under that title. */
  success_message: string;
}

export interface SalesPageConfig {
  /** Main button label. */
  cta_label: string;
  /** Free product settings. */
  free: FreeOfferConfig;
  /** @deprecated Regions are no longer asked: one Chariow link handles every country. */
  region_question: string;
  /** @deprecated See region_question. */
  region_hint: string;
  /** Everything the product page shows around the product. */
  page: ProductPageContent;
  /** Optional step asking for an email before redirecting to the checkout. */
  capture: {
    mode: CaptureMode;
    title: string;
    subtitle: string;
    email_label: string;
    /** Also ask for a first name. */
    ask_name: boolean;
    /** Unchecked marketing checkbox. Leave empty for no checkbox. */
    consent_label: string;
    /** Submit button label. */
    button_label: string;
    /** Link label to skip the step (only when mode = optional). */
    skip_label: string;
  };
}

export const DEFAULT_PRODUCT_PAGE: ProductPageContent = {
  badge: "Produit digital",
  format_badge: "",
  price: null,
  compare_price: null,
  currency: "XOF",
  price_eur: null,
  compare_price_eur: null,
  price_usd: null,
  compare_price_usd: null,
  highlights: [],
  trust: [
    { icon: "lock", label: "Paiement sécurisé" },
    { icon: "bolt", label: "Accès immédiat" },
  ],
  secondary_label: "Voir le contenu",
  payment_note: "Mobile Money, carte bancaire, Apple Pay et Google Pay selon votre pays.",
  guarantee: "",
  previews: [],
  testimonials: [],
  downloads: "",
  hero_style: "card",
  scene_image: "",
  contents_title: "Ce que contient ce produit",
  benefits: [],
  details: [],
};

export const DEFAULT_FREE_OFFER: FreeOfferConfig = {
  enabled: false,
  file_url: "",
  file_label: "Télécharger le document",
  email_subject: "",
  email_message: "",
  success_title: "C'est prêt",
  success_message: "Vous pouvez le télécharger tout de suite. Nous vous l'envoyons aussi par email.",
};

export const DEFAULT_SALES_PAGE_CONFIG: SalesPageConfig = {
  cta_label: "Acheter maintenant",
  free: DEFAULT_FREE_OFFER,
  region_question: "Où habitez-vous ?",
  region_hint: "",
  page: DEFAULT_PRODUCT_PAGE,
  capture: {
    mode: "off",
    title: "Où devons-nous vous écrire ?",
    subtitle: "",
    email_label: "Votre email",
    ask_name: false,
    consent_label: "",
    button_label: "Continuer",
    skip_label: "Continuer sans email",
  },
};

const MAX = { short: 80, long: 240, label: 160, body: 600, url: 600 } as const;

function text(value: unknown, fallback: string, max: number, allowEmpty = false): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim().slice(0, max);
  if (!trimmed && !allowEmpty) return fallback;
  return trimmed;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function amount(value: unknown): number | null {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value.replace(",", ".").replace(/\s/g, ""))
        : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

function list<T>(raw: unknown, max: number, map: (item: Record<string, unknown>) => T | null): T[] {
  if (!Array.isArray(raw)) return [];
  const out: T[] = [];
  for (const entry of raw) {
    if (out.length >= max) break;
    const value = map(asObject(entry));
    if (value) out.push(value);
  }
  return out;
}

function iconItems(raw: unknown, fallback: PageItem[], max: number): PageItem[] {
  // Not set at all: keep the defaults. Set (even to an empty list): the editor's choice wins.
  if (!Array.isArray(raw)) return fallback;
  return list(raw, max, (item) => {
    const label = text(item["label"], "", MAX.short);
    if (!label) return null;
    const icon = (PAGE_ICONS as readonly string[]).includes(item["icon"] as string)
      ? (item["icon"] as PageIcon)
      : "check";
    return { icon, label };
  });
}

function resolvePreviews(src: Record<string, unknown>): string[] {
  const urls = Array.isArray(src["previews"])
    ? src["previews"]
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.trim().slice(0, MAX.url))
        .filter(Boolean)
        .slice(0, 4)
    : [];
  if (urls.length > 0) return urls;
  // Older pages stored a single "gallery_image".
  const legacy = typeof src["gallery_image"] === "string" ? src["gallery_image"].trim() : "";
  return legacy ? [legacy.slice(0, MAX.url)] : [];
}

function resolveProductPage(raw: unknown): ProductPageContent {
  const d = DEFAULT_PRODUCT_PAGE;
  const src = asObject(raw);
  const currency =
    typeof src["currency"] === "string" && /^[A-Za-z]{3}$/.test(src["currency"].trim())
      ? src["currency"].trim().toUpperCase()
      : d.currency;

  return {
    badge: text(src["badge"], d.badge, MAX.short, true),
    format_badge: text(src["format_badge"], "", MAX.short, true),
    price: amount(src["price"]),
    compare_price: amount(src["compare_price"]),
    currency,
    price_eur: amount(src["price_eur"]),
    compare_price_eur: amount(src["compare_price_eur"]),
    price_usd: amount(src["price_usd"]),
    compare_price_usd: amount(src["compare_price_usd"]),
    highlights: iconItems(src["highlights"], d.highlights, 3),
    trust: iconItems(src["trust"], d.trust, 4),
    secondary_label: text(src["secondary_label"], d.secondary_label, MAX.short),
    payment_note: text(
      src["payment_note"],
      Array.isArray(src["trust"]) || "payment_note" in src ? "" : d.payment_note,
      MAX.long,
      true,
    ),
    guarantee: text(src["guarantee"], "", MAX.long, true),
    previews: resolvePreviews(src),
    testimonials: list(src["testimonials"], 3, (item) => {
      const quote = text(item["quote"], "", 300);
      if (!quote) return null;
      return { quote, author: text(item["author"], "", 80, true) };
    }),
    downloads: text(src["downloads"], "", 24, true),
    hero_style: src["hero_style"] === "photo" ? "photo" : "card",
    scene_image: text(src["scene_image"], "", MAX.url, true),
    contents_title: text(src["contents_title"], d.contents_title, MAX.long),
    benefits: list(src["benefits"], 8, (item) => {
      const title = text(item["title"], "", MAX.short);
      if (!title) return null;
      return { title, text: text(item["text"], "", MAX.body, true) };
    }),
    details: list(src["details"], 10, (item) => {
      const label = text(item["label"], "", MAX.short);
      const value = text(item["value"], "", MAX.long);
      return label && value ? { label, value } : null;
    }),
  };
}

/**
 * Merges whatever is stored (or sent by the editor) with the defaults.
 * Blank required texts fall back to defaults; optional ones may be empty.
 */
export function resolvePageConfig(raw: unknown): SalesPageConfig {
  const d = DEFAULT_SALES_PAGE_CONFIG;
  const src = asObject(raw);
  const cap = asObject(src["capture"]);

  const mode: CaptureMode =
    cap["mode"] === "optional" || cap["mode"] === "required" ? cap["mode"] : "off";

  const free = asObject(src["free"]);
  const df = DEFAULT_FREE_OFFER;

  return {
    cta_label: text(src["cta_label"], d.cta_label, MAX.short),
    free: {
      enabled: free["enabled"] === true,
      file_url: text(free["file_url"], "", MAX.url, true),
      file_label: text(free["file_label"], df.file_label, MAX.short),
      email_subject: text(free["email_subject"], "", MAX.label, true),
      email_message: text(free["email_message"], "", MAX.body, true),
      success_title: text(free["success_title"], df.success_title, MAX.short),
      success_message: text(free["success_message"], df.success_message, MAX.long),
    },
    region_question: text(src["region_question"], d.region_question, MAX.long),
    region_hint: text(src["region_hint"], d.region_hint, MAX.long, true),
    page: resolveProductPage(src["page"]),
    capture: {
      mode,
      title: text(cap["title"], d.capture.title, MAX.long),
      subtitle: text(cap["subtitle"], d.capture.subtitle, MAX.long, true),
      email_label: text(cap["email_label"], d.capture.email_label, MAX.short),
      ask_name: cap["ask_name"] === true,
      consent_label: text(cap["consent_label"], "", MAX.label, true),
      button_label: text(cap["button_label"], d.capture.button_label, MAX.short),
      skip_label: text(cap["skip_label"], d.capture.skip_label, MAX.short),
    },
  };
}
