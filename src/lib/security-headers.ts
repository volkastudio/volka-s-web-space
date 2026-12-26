/**
 * Security headers sent with every response (wired in src/server.ts).
 *
 * The Content-Security-Policy is in REPORT-ONLY mode: browsers block nothing, they only report what
 * the policy would have blocked to /api/csp-report, which logs it in `security_events`
 * (type `csp_violation`). When those reports have stayed quiet for a while, switch CSP_HEADER to
 * "content-security-policy" and add "upgrade-insecure-requests" to the policy.
 *
 * 'unsafe-inline' stays for scripts and styles: the SSR bootstrap and inline styles need it.
 * Removing it needs a per-request nonce, which is a separate change. When it goes, the inline
 * <script type="speculationrules"> of the root route will need 'inline-speculation-rules'.
 *
 * Static files (JS, CSS, images) are served by the Vercel CDN without going through the server,
 * so they do not carry these headers. That is fine: the policy only matters on HTML documents.
 */

export const CSP_REPORT_PATH = "/api/csp-report";

/** Rename to "content-security-policy" to enforce the policy. */
export const CSP_HEADER = "content-security-policy-report-only";

/**
 * One year, this host only. `includeSubDomains` and `preload` are deliberately left out: browsers
 * keep the rule for as long as max-age says, so they should only be added once every subdomain
 * (webmail, mail host…) is known to work over HTTPS.
 */
export const HSTS_VALUE = "max-age=31536000";

export const PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=(), payment=()";

const SELF = "'self'";

const CSP: Record<string, string[]> = {
  "default-src": [SELF],
  // Meta Pixel (connect.facebook.net) and Microsoft Clarity (loader + collector on *.clarity.ms)
  "script-src": [SELF, "'unsafe-inline'", "https://connect.facebook.net", "https://*.clarity.ms"],
  "style-src": [SELF, "'unsafe-inline'"],
  "img-src": [
    SELF,
    "data:",
    "blob:",
    "https://*.supabase.co",
    "https://www.facebook.com",
    "https://*.clarity.ms",
    "https://c.bing.com",
  ],
  "media-src": [SELF, "blob:", "https://*.supabase.co"],
  "font-src": [SELF, "data:"],
  "connect-src": [
    SELF,
    "https://*.supabase.co",
    "wss://*.supabase.co",
    "https://connect.facebook.net",
    "https://www.facebook.com",
    "https://*.clarity.ms",
  ],
  // The admin mail viewer renders messages in a same-origin iframe
  "frame-src": [SELF],
  "frame-ancestors": [SELF],
  "base-uri": [SELF],
  "form-action": [SELF, "https://*.chariow.com"],
  "object-src": ["'none'"],
  "report-uri": [CSP_REPORT_PATH],
};

export function buildCsp(): string {
  return Object.entries(CSP)
    .map(([directive, sources]) => `${directive} ${sources.join(" ")}`)
    .join("; ");
}

function isHttps(request: Request): boolean {
  if (request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https") return true;
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Returns the response with the security headers added. A header the route already set is kept.
 * The body is passed through as is, so streamed pages keep streaming.
 */
export function withSecurityHeaders(request: Request, response: Response): Response {
  // Informational responses cannot be rebuilt with the Response constructor.
  if (response.status < 200 || response.status > 599) return response;

  const headers = new Headers(response.headers);
  const add = (name: string, value: string) => {
    if (!headers.has(name)) headers.set(name, value);
  };

  add("x-content-type-options", "nosniff");
  add("referrer-policy", "strict-origin-when-cross-origin");
  if (isHttps(request)) add("strict-transport-security", HSTS_VALUE);

  // Page-level headers only make sense on HTML documents, not on JSON, images or the GIF pixel.
  const contentType = headers.get("content-type") ?? "";
  if (contentType.includes("text/html")) {
    add("x-frame-options", "SAMEORIGIN");
    add("permissions-policy", PERMISSIONS_POLICY);
    add(CSP_HEADER, buildCsp());
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
