// Tells the browser which country it is visiting from, so the product page can show the payment
// methods that exist there. The country comes from the header the host (Vercel or Cloudflare) adds to
// every request; nothing is stored, no cookie is set and the IP address is not read.

const COUNTRY_HEADERS = ["x-vercel-ip-country", "cf-ipcountry", "x-country-code"] as const;

export function handleVisitorCountry(request: Request): Response {
  let country: string | null = null;
  for (const name of COUNTRY_HEADERS) {
    const raw = request.headers.get(name)?.trim().toUpperCase() ?? "";
    // XX = unknown, T1 = Tor (Cloudflare)
    if (/^[A-Z]{2}$/.test(raw) && raw !== "XX" && raw !== "T1") {
      country = raw;
      break;
    }
  }
  return new Response(JSON.stringify({ country }), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // Depends on who is asking: never cached by a CDN or the browser.
      "cache-control": "private, no-store",
    },
  });
}
