import { formatPrice } from "./format-price";

// Price shown on the product page, in the currency of the visitor's country.
//
// The base price (typed in the editor, in the product's currency) is what the page shows to
// everybody by default. Visitors from Europe see euros and visitors from North America see dollars:
//   - when the exact EUR / USD price is filled in the editor (Ventes → Éditeur → Prix), the page
//     shows that exact amount, with no "≈";
//   - otherwise the page shows an approximate conversion written with "≈", using the rates below.
//
// The rates below are only the fallback (units of each currency for 1 euro). The CFA franc is fixed
// to the euro by treaty (655.957). USD, GBP and CAD move every day (last set: 4 December 2026,
// Banque de France), which is why exact prices from the editor are better.

const PER_EUR: Readonly<Record<string, number>> = {
  EUR: 1,
  XOF: 655.957,
  XAF: 655.957,
  USD: 1.08,
  GBP: 0.834,
  CAD: 1.541,
};

// Europe (including the countries outside the euro zone) sees euros.
const EUROPE = new Set([
  "AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK",
  "AD", "MC", "SM", "VA", "ME", "XK", "AL", "BA", "MK", "RS",
  "GB", "CH", "LI", "NO", "IS", "SE", "DK", "PL", "CZ", "HU", "RO", "BG", "UA", "MD",
]);
// North America sees dollars.
const DOLLAR = new Set(["US", "CA"]);

/** Exact prices typed in the editor, per display currency. */
export type FixedPrices = Partial<Record<"EUR" | "USD", { price: number | null; compare: number | null }>>;

/**
 * Currency to show to a visitor from `country`. Everybody else (Africa, unknown country...) sees the
 * base currency, unchanged.
 */
export function currencyForCountry(country: string | null, base: string): string {
  const baseCode = base.toUpperCase();
  if (!country) return baseCode;
  const code = country.toUpperCase();
  const target = EUROPE.has(code) ? "EUR" : DOLLAR.has(code) ? "USD" : baseCode;
  // Never convert from or to a currency we have no rate for.
  return PER_EUR[target] !== undefined && PER_EUR[baseCode] !== undefined ? target : baseCode;
}

function convert(amount: number, from: string, to: string): number {
  const fromRate = PER_EUR[from.toUpperCase()];
  const toRate = PER_EUR[to.toUpperCase()];
  if (fromRate === undefined || toRate === undefined) return amount;
  return (amount / fromRate) * toRate;
}

// Whole units from 10 up, half units below: "23 €", "4,50 €".
function tidy(value: number): number {
  return value >= 10 ? Math.round(value) : Math.round(value * 2) / 2;
}

/** Approximate amount in `target`, or null when there is no rate or nothing to convert. Used by the editor as a hint. */
export function suggestedAmount(amount: number | null, base: string, target: "EUR" | "USD"): number | null {
  if (amount === null || PER_EUR[base.toUpperCase()] === undefined || base.toUpperCase() === target) return null;
  return tidy(convert(amount, base, target));
}

export interface ShownPrice {
  price: string;
  /** Crossed-out earlier price, or null. */
  compare: string | null;
  /** True when the amount is a conversion (written with "≈"), false when it is exact. */
  approximate: boolean;
}

/** The price and earlier price as the visitor from `country` should read them. */
export function resolveShownPrice({
  price,
  compare,
  base,
  country,
  fixed,
}: {
  price: number;
  compare: number | null;
  base: string;
  country: string | null;
  fixed?: FixedPrices | undefined;
}): ShownPrice {
  const shown = currencyForCountry(country, base);

  // Base currency: exactly what was typed.
  if (shown === base.toUpperCase()) {
    return {
      price: formatPrice(price, base),
      compare: compare !== null && compare > price ? formatPrice(compare, base) : null,
      approximate: false,
    };
  }

  // Exact price typed for this currency in the editor.
  const exact = fixed?.[shown as "EUR" | "USD"];
  if (exact && exact.price !== null) {
    return {
      price: formatPrice(exact.price, shown),
      compare:
        exact.compare !== null && exact.compare > exact.price ? formatPrice(exact.compare, shown) : null,
      approximate: false,
    };
  }

  // Nothing typed: approximate conversion.
  const approx = (value: number) => `≈ ${formatPrice(tidy(convert(value, base, shown)), shown)}`;
  return {
    price: approx(price),
    compare: compare !== null && compare > price ? approx(compare) : null,
    approximate: true,
  };
}
