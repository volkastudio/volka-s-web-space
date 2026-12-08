/**
 * Pure CSV parsing, template download, and row mapping for prospects import.
 * Shared by both the browser (preview) and the server (import).
 */
import { parseCsv } from "@/lib/sales/product-csv";
import { normalizeCountryCode } from "@/lib/outreach/rules";

export const PROSPECT_CSV_COLUMNS = [
  "email",
  "first_name",
  "last_name",
  "company",
  "job_title",
  "country",
  "city",
  "language",
  "sector",
  "company_size",
  "phone",
  "website",
  "linkedin_url",
  "instagram_handle",
  "source",
  "legal_basis",
  "custom_first_line",
  "tags",
] as const;

export function buildProspectCsvTemplate(): string {
  const header = PROSPECT_CSV_COLUMNS.join(",");
  const example = [
    "camille.laurent@atelier-exemple.fr",
    "Camille",
    "Laurent",
    "Atelier Exemple",
    "Fondatrice",
    "FR",
    "Lyon",
    "fr",
    "Architecture",
    "1-10",
    "+33612345678",
    "https://atelier-exemple.fr",
    "https://linkedin.com/in/camille-laurent",
    "@atelier.exemple",
    "linkedin",
    "legitimate_interest",
    "J'ai vu votre dernière réalisation à Lyon.",
    "architecture|france",
  ].join(",");
  return `${header}\n${example}\n`;
}

export interface ParsedProspectRow {
  lineNumber: number;
  email: string;
  firstName: string;
  lastName: string;
  company: string;
  jobTitle: string;
  country: string;
  city: string;
  language: "fr" | "en";
  sector: string;
  companySize: string;
  phone: string;
  website: string;
  linkedinUrl: string;
  instagramHandle: string;
  source: string;
  legalBasis: "legitimate_interest" | "consent" | "existing_client";
  customFirstLine: string;
  tags: string[];
  error?: string | undefined;
}

function pick(row: Record<string, string>, keys: string[]): string {
  for (const k of keys) {
    const val = row[k]?.trim();
    if (val) return val;
  }
  return "";
}

export function parseProspectCsvText(
  csvText: string,
  defaults?: {
    source?: string | undefined;
    country?: string | undefined;
    language?: "fr" | "en" | undefined;
  },
): ParsedProspectRow[] {
  const rawRows = parseCsv(csvText);
  return rawRows.map((row, idx) => {
    const email = pick(row, ["email", "e-mail", "mail", "courriel"]).toLowerCase();
    const firstName = pick(row, ["first_name", "prenom", "prénom", "firstname"]);
    const lastName = pick(row, ["last_name", "nom", "lastname"]);
    const company = pick(row, ["company", "societe", "société", "entreprise"]);
    const jobTitle = pick(row, ["job_title", "poste", "fonction", "role", "titre"]);
    const rawCountry = pick(row, ["country", "pays", "country_code"]) || defaults?.country || "";
    const country = rawCountry ? normalizeCountryCode(rawCountry) : "";
    const city = pick(row, ["city", "ville"]);
    const rawLang = (
      pick(row, ["language", "langue", "lang"]) ||
      defaults?.language ||
      "fr"
    ).toLowerCase();
    const language: "fr" | "en" = rawLang.startsWith("en") ? "en" : "fr";
    const sector = pick(row, ["sector", "secteur", "industry"]);
    const companySize = pick(row, ["company_size", "taille", "size"]);
    const phone = pick(row, ["phone", "telephone", "téléphone", "whatsapp"]);
    const website = pick(row, ["website", "site", "url"]);
    const linkedinUrl = pick(row, ["linkedin_url", "linkedin"]);
    const instagramHandle = pick(row, ["instagram_handle", "instagram", "ig"]);
    const source = pick(row, ["source", "origine"]) || defaults?.source || "";
    const rawBasis = pick(row, ["legal_basis", "base_legale", "base_légale"]).toLowerCase();
    const legalBasis: "legitimate_interest" | "consent" | "existing_client" =
      rawBasis === "consent" || rawBasis === "consentement"
        ? "consent"
        : rawBasis === "existing_client" || rawBasis === "client"
          ? "existing_client"
          : "legitimate_interest";
    const customFirstLine = pick(row, [
      "custom_first_line",
      "premiere_phrase",
      "première_phrase",
      "icebreaker",
    ]);
    const tags = pick(row, ["tags", "etiquettes", "étiquettes"])
      .split(/[|,]/)
      .map((t) => t.trim())
      .filter(Boolean);

    let error: string | undefined;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      error = "Email invalide ou absent";
    } else if (!country || country.length !== 2) {
      error = "Pays obligatoire (code 2 lettres, ex: FR, GB)";
    } else if (!source) {
      error = "Source obligatoire";
    }

    return {
      lineNumber: idx + 2,
      email,
      firstName,
      lastName,
      company,
      jobTitle,
      country,
      city,
      language,
      sector,
      companySize,
      phone,
      website,
      linkedinUrl,
      instagramHandle,
      source,
      legalBasis,
      customFirstLine,
      tags,
      ...(error ? { error } : {}),
    };
  });
}
