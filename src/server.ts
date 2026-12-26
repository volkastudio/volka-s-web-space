import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { localeRedirectTarget } from "./lib/locale/url";
import { CSP_REPORT_PATH, withSecurityHeaders } from "./lib/security-headers";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

const appHandler = {
  async fetch(request: Request, env: unknown, ctx: unknown): Promise<Response> {
    try {
      const url = new URL(request.url);

      // Content-Security-Policy violation reports (policy is report-only, see lib/security-headers.ts)
      if (url.pathname === CSP_REPORT_PATH) {
        const { handleCspReport } = await import("./lib/csp-report.server");
        return await handleCspReport(request);
      }
      if (url.pathname === "/api/m" || url.pathname === "/api/m/pixel.gif") {
        const { handleAnalyticsIngest } = await import("./lib/analytics/ingest.server");
        return await handleAnalyticsIngest(request);
      }

      // Visitor's country (for the payment methods banner of the product pages)
      if (url.pathname === "/api/c" && request.method === "GET") {
        const { handleVisitorCountry } = await import("./lib/geo.server");
        return handleVisitorCountry(request);
      }

      // Dynamic sitemap: includes every published journal article and case study
      if (
        url.pathname === "/sitemap.xml" &&
        (request.method === "GET" || request.method === "HEAD")
      ) {
        const { handleSitemap } = await import("./lib/sitemap.server");
        return await handleSitemap();
      }

      // Instagram Webhook (Phase IG-1/IG-2)
      if (url.pathname === "/api/ig/webhook") {
        if (request.method === "GET") {
          const { handleWebhookChallenge } = await import("./lib/instagram/webhook.server");
          return handleWebhookChallenge(url);
        }
        if (request.method === "POST") {
          const { handleWebhookPost } = await import("./lib/instagram/webhook.server");
          const waitUntil = (ctx as { waitUntil?: (p: Promise<unknown>) => void } | undefined)
            ?.waitUntil;
          return await handleWebhookPost(request, waitUntil?.bind(ctx));
        }
        return new Response("Method Not Allowed", { status: 405 });
      }

      // Scheduled tasks (protected by CRON_SECRET)
      if (url.pathname === "/api/cron/mail-sync" || url.pathname === "/api/cron/outreach-send") {
        if (request.method !== "GET" && request.method !== "POST") {
          return new Response("Method Not Allowed", { status: 405 });
        }
        const { isAuthorizedCronRequest } = await import("./lib/outreach/cron-auth.server");
        if (!isAuthorizedCronRequest(request)) {
          return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
        }

        if (url.pathname === "/api/cron/mail-sync") {
          const { syncAllMailAccounts } = await import("./lib/admin/mail-sync.server");
          const result = await syncAllMailAccounts();
          return Response.json({ ok: true, ...result });
        }

        const { processDueOutreachSends } = await import("./lib/outreach/sender.server");
        const result = await processDueOutreachSends(15);
        return Response.json({ ok: true, ...result });
      }

      // RFC 8058 One-Click Unsubscribe POST handler
      if (url.pathname === "/api/unsubscribe" && request.method === "POST") {
        const email = url.searchParams.get("email") || "";
        const token = url.searchParams.get("token") || "";
        const { verifyUnsubscribeToken, suppressEmail } = await import("./lib/sales/sales.server");
        if (!email || !token || !verifyUnsubscribeToken(email, token)) {
          return new Response("Invalid token", { status: 400 });
        }
        await suppressEmail(email, "unsubscribe");
        return Response.json({ ok: true });
      }

      // First visit on a French address from an English browser (or with an English choice saved):
      // send the visitor to the /en version. Search engines are never redirected.
      // (Placed after every /api route so webhooks, cron and one-click unsubscribe are never redirected.)
      const redirectTo = localeRedirectTarget(request);
      if (redirectTo) {
        return new Response(null, {
          status: 302,
          headers: {
            location: redirectTo,
            vary: "Accept-Language, Cookie, User-Agent",
            "cache-control": "private, no-store",
          },
        });
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};

// Every response (pages, API, redirects, error pages) leaves with the security headers.
export default {
  async fetch(request: Request, env: unknown, ctx: unknown): Promise<Response> {
    return withSecurityHeaders(request, await appHandler.fetch(request, env, ctx));
  },
};
