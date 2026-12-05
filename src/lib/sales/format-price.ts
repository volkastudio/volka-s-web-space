/**
 * Writes a price the way the page shows it: "29 990 FCFA", "49,90 €", "$29".
 * The amount is always in `currency`; Chariow converts at checkout for visitors in other countries.
 */
export function formatPrice(amount: number, currency: string): string {
  const code = currency.toUpperCase();
  const digits = Number.isInteger(amount) ? 0 : 2;

  if (code === "XOF" || code === "XAF") {
    const grouped = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: digits }).format(amount);
    return `${grouped} FCFA`;
  }

  try {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: code,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(amount);
  } catch {
    return `${amount} ${code}`;
  }
}

/** Whole-number discount, or null when there is no real reduction. */
export function discountPercent(price: number, compare: number | null): number | null {
  if (compare === null || compare <= price || compare <= 0) return null;
  const pct = Math.round((1 - price / compare) * 100);
  return pct >= 1 ? pct : null;
}
