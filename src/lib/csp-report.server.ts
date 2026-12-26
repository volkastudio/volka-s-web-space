// Receives Content-Security-Policy violation reports (POST /api/csp-report).
// Public by nature (browsers send these without credentials), so it is bounded: small bodies only,
// a per-visitor rate limit, one log line per hour for the same violation, and always a 204 answer.
import { hashIdentifier, logSecurityEvent } from "@/lib/admin/security.server";
import { isNoiseViolation, parseCspReports, violationKey } from "@/lib/csp-report";

const MAX_BODY_CHARS = 8 * 1024;
const MAX_REQUESTS_PER_MINUTE = 20;
const DEDUPE_WINDOW_MS = 60 * 60 * 1000;
const MAX_TRACKED_KEYS = 500;

const requestLog = new Map<string, number[]>();
const lastLogged = new Map<string, number>();

function noContent(): Response {
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}

function clientIp(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

function isRateLimited(visitor: string): boolean {
  const now = Date.now();
  const recent = (requestLog.get(visitor) ?? []).filter((t) => t > now - 60_000);
  if (recent.length >= MAX_REQUESTS_PER_MINUTE) {
    requestLog.set(visitor, recent);
    return true;
  }
  recent.push(now);
  requestLog.set(visitor, recent);

  if (requestLog.size > 5_000) {
    for (const [key, stamps] of requestLog) {
      if (stamps.every((t) => t <= now - 60_000)) requestLog.delete(key);
    }
  }
  return false;
}

/** Returns true the first time a key is seen within the dedupe window. */
function claimLogSlot(key: string): boolean {
  const now = Date.now();
  const previous = lastLogged.get(key);
  if (previous !== undefined && now - previous < DEDUPE_WINDOW_MS) return false;

  if (lastLogged.size >= MAX_TRACKED_KEYS) {
    for (const [k, t] of lastLogged) {
      if (now - t >= DEDUPE_WINDOW_MS) lastLogged.delete(k);
    }
    // Still full: stop logging new kinds until the window passes rather than grow without limit.
    if (lastLogged.size >= MAX_TRACKED_KEYS) return false;
  }
  lastLogged.set(key, now);
  return true;
}

export async function handleCspReport(request: Request): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405 });

  try {
    const declared = Number(request.headers.get("content-length") ?? 0);
    if (declared > MAX_BODY_CHARS) return noContent();

    const body = await request.text();
    if (body.length > MAX_BODY_CHARS) return noContent();

    let raw: unknown;
    try {
      raw = JSON.parse(body);
    } catch {
      return noContent();
    }

    const salt = process.env["SECRET_SALT"] || process.env["ANALYTICS_SALT"] || "";
    const ip = clientIp(request.headers);
    const ipHash = salt ? (await hashIdentifier(ip, salt)).slice(0, 16) : null;
    if (isRateLimited(ipHash ?? ip)) return noContent();

    for (const violation of parseCspReports(raw)) {
      if (isNoiseViolation(violation)) continue;
      if (!claimLogSlot(violationKey(violation))) continue;

      await logSecurityEvent({
        type: "csp_violation",
        severity: "info",
        ipHash,
        path: violation.page || null,
        details: {
          directive: violation.directive,
          blocked: violation.blocked,
          source: violation.source,
          disposition: violation.disposition,
        },
      });
    }
  } catch (err) {
    console.error("[CspReport] Failed to handle report:", err);
  }

  return noContent();
}
