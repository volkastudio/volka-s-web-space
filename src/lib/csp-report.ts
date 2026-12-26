/**
 * Reading of Content-Security-Policy violation reports (pure functions, no I/O).
 * Browsers send them either in the legacy `report-uri` shape ({ "csp-report": {…} }) or in the
 * Reporting API shape ([{ type: "csp-violation", body: {…} }]); both are accepted.
 */

export interface CspViolation {
  /** Directive that would have blocked the request, e.g. "script-src-elem". */
  directive: string;
  /** What was blocked: an origin, or a keyword such as "inline", "eval", "data". */
  blocked: string;
  /** File that triggered it (origin and path, no query string). */
  source: string;
  /** Page path (no query string). */
  page: string;
  disposition: string;
}

const MAX_FIELD = 200;
const MAX_REPORTS_PER_REQUEST = 5;

/** Schemes of browser extensions and internal pages: noise that no site change can fix. */
const NOISE_PREFIXES = [
  "chrome-extension:",
  "moz-extension:",
  "safari-extension:",
  "safari-web-extension:",
  "webkit-masked-url:",
  "about:",
  "chrome:",
  "edge:",
  "opera:",
];

function text(value: unknown): string {
  return typeof value === "string" ? value.slice(0, MAX_FIELD) : "";
}

function originOf(value: string): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.origin === "null" ? url.protocol.replace(":", "") : url.origin;
  } catch {
    return value; // keywords: inline, eval, data, blob…
  }
}

function originAndPath(value: string): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`.slice(0, MAX_FIELD);
  } catch {
    return value;
  }
}

function pathOf(value: string): string {
  if (!value) return "";
  try {
    return new URL(value).pathname.slice(0, MAX_FIELD);
  } catch {
    return "";
  }
}

function fromBody(body: Record<string, unknown>): CspViolation | null {
  const directive =
    text(body["effective-directive"]) ||
    text(body["effectiveDirective"]) ||
    text(body["violated-directive"]) ||
    text(body["violatedDirective"]);
  if (!directive) return null;

  return {
    directive,
    blocked: originOf(text(body["blocked-uri"]) || text(body["blockedURL"]) || text(body["blockedURI"])),
    source: originAndPath(text(body["source-file"]) || text(body["sourceFile"])),
    page: pathOf(text(body["document-uri"]) || text(body["documentURL"]) || text(body["documentURI"])),
    disposition: text(body["disposition"]) || "report",
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Extracts the violations of a report payload (at most a handful per request). */
export function parseCspReports(raw: unknown): CspViolation[] {
  const bodies: Record<string, unknown>[] = [];

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (isRecord(item) && isRecord(item["body"])) bodies.push(item["body"]);
    }
  } else if (isRecord(raw)) {
    if (isRecord(raw["csp-report"])) bodies.push(raw["csp-report"]);
    else if (isRecord(raw["body"])) bodies.push(raw["body"]);
  }

  const violations: CspViolation[] = [];
  for (const body of bodies.slice(0, MAX_REPORTS_PER_REQUEST)) {
    const violation = fromBody(body);
    if (violation) violations.push(violation);
  }
  return violations;
}

/** True for reports caused by extensions or browser internals, which are not worth logging. */
export function isNoiseViolation(v: CspViolation): boolean {
  const candidates = [v.blocked, v.source];
  return candidates.some((value) => NOISE_PREFIXES.some((prefix) => value.startsWith(prefix)));
}

/** Same blocked thing, same directive, same page: one log line per hour is enough. */
export function violationKey(v: CspViolation): string {
  return `${v.directive}|${v.blocked}|${v.page}`;
}
