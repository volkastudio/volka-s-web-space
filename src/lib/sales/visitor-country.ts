import * as React from "react";

// The visitor's country (ISO code), asked once per page load from /api/c. Nothing is stored.
// Shared by the payment methods banner and the price shown on the product page.
let countryRequest: Promise<string | null> | null = null;

function requestCountry(): Promise<string | null> {
  countryRequest ??= fetch("/api/c", { cache: "no-store" })
    .then((res) => (res.ok ? (res.json() as Promise<{ country?: unknown }>) : { country: null }))
    .then((json) => (typeof json.country === "string" ? json.country : null))
    .catch(() => null);
  return countryRequest;
}

/** null while the country is being asked, or when it is unknown. */
export function useVisitorCountry(): string | null {
  const [country, setCountry] = React.useState<string | null>(null);
  React.useEffect(() => {
    let alive = true;
    void requestCountry().then((value) => {
      if (alive) setCountry(value);
    });
    return () => {
      alive = false;
    };
  }, []);
  return country;
}
