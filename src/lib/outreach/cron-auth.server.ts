import crypto from "node:crypto";

/**
 * Verifies incoming cron requests against `CRON_SECRET` using constant-time comparison.
 * Accepts `Authorization: Bearer <secret>` or `x-cron-secret: <secret>`.
 * Fails closed if `CRON_SECRET` is unset.
 */
export function isAuthorizedCronRequest(request: Request): boolean {
  const expected = (process.env["CRON_SECRET"] || "").trim();
  if (!expected) return false;

  const authHeader = request.headers.get("authorization") || "";
  const bearer = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  const headerSecret = (request.headers.get("x-cron-secret") || "").trim();
  const provided = bearer || headerSecret;
  if (!provided) return false;

  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
