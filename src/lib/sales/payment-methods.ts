// Payment methods shown in the banner of the product pages. The pictures are the SVG files of
// public/payment-methode/<id>.svg.
//
// To add one: drop the SVG in that folder, named after its id, and add a line below.
// "countries" are ISO codes (SN, CI, BJ, TG, BF, ML, NE, FR...) of the countries where the method
// can be used:
//   - left out  = shown to everybody;
//   - listed    = shown only to visitors from those countries;
//   - [] (empty) = not checked yet: only shown in the full list (visitor country unknown or not listed).
// The banner is information only: what the buyer can really use is decided by the checkout (Chariow).
// Keep this list in line with what is switched on in your Chariow store.

export type PaymentKind = "mobile_money" | "card" | "wallet" | "crypto";

export interface PaymentMethod {
  id: string;
  label: string;
  kind: PaymentKind;
  countries?: readonly string[] | undefined;
}

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  // Mobile money
  { id: "wave", label: "Wave", kind: "mobile_money", countries: ["SN", "CI", "ML", "BF", "GM", "UG"] },
  {
    id: "orange_money",
    label: "Orange Money",
    kind: "mobile_money",
    countries: ["SN", "CI", "ML", "BF", "NE", "GN", "CM", "CD", "MG"],
  },
  {
    id: "mtn",
    label: "MTN MoMo",
    kind: "mobile_money",
    countries: ["BJ", "CI", "CM", "CG", "GH", "GN", "RW", "UG", "ZM"],
  },
  {
    id: "moov",
    label: "Moov Money",
    kind: "mobile_money",
    countries: ["BJ", "TG", "CI", "BF", "NE", "ML", "TD", "CF", "GA"],
  },
  {
    id: "airtel",
    label: "Airtel Money",
    kind: "mobile_money",
    countries: ["NE", "TD", "GA", "CG", "CD", "MG", "KE", "UG", "TZ", "ZM", "MW", "RW"],
  },
  { id: "celtiis", label: "Celtiis Cash", kind: "mobile_money", countries: ["BJ"] },
  { id: "freemoney", label: "Free Money", kind: "mobile_money", countries: ["SN"] },
  {
    id: "coris_money",
    label: "Coris Money",
    kind: "mobile_money",
    countries: ["BF", "CI", "BJ", "TG", "ML", "NE", "SN"],
  },
  { id: "djamo", label: "Djamo", kind: "mobile_money", countries: ["CI", "SN"] },
  {
    id: "mpesa",
    label: "M-Pesa",
    kind: "mobile_money",
    countries: ["KE", "TZ", "CD", "MZ", "GH", "LS", "ET", "EG"],
  },
  // To check, then fill in the countries: until then they only appear in the full list.
  { id: "mixx", label: "Mixx by Yas", kind: "mobile_money", countries: [] },
  { id: "emoney", label: "E-Money", kind: "mobile_money", countries: [] },

  // Cards and wallets (everywhere). Apple Pay and Google Pay show up as soon as their SVG files
  // (apple_pay.svg, google_pay.svg) are in the folder.
  { id: "card", label: "Carte bancaire", kind: "card" },
  { id: "apple_pay", label: "Apple Pay", kind: "wallet" },
  { id: "google_pay", label: "Google Pay", kind: "wallet" },

  // Crypto (everywhere)
  { id: "btc", label: "Bitcoin", kind: "crypto" },
  { id: "eth", label: "Ethereum", kind: "crypto" },
  { id: "usdt", label: "USDT", kind: "crypto" },
  { id: "usdc", label: "USDC", kind: "crypto" },
];

export function paymentMethodSrc(id: string): string {
  return `/payment-methode/${id}.svg`;
}

/**
 * The methods to show to a visitor from `country` (ISO code, or null when unknown).
 * Unknown country, or a country the list knows too little about: everything is shown.
 */
export function paymentMethodsFor(country: string | null): readonly PaymentMethod[] {
  if (!country) return PAYMENT_METHODS;
  const code = country.toUpperCase();
  const matching = PAYMENT_METHODS.filter((m) => m.countries === undefined || m.countries.includes(code));
  return matching.length >= 3 ? matching : PAYMENT_METHODS;
}
