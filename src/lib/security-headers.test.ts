import { describe, expect, it } from "vitest";

import { isNoiseViolation, parseCspReports, violationKey } from "./csp-report";
import {
  buildCsp,
  CSP_HEADER,
  CSP_REPORT_PATH,
  HSTS_VALUE,
  withSecurityHeaders,
} from "./security-headers";

const httpsRequest = new Request("https://volkastudio.com/journal");
const httpRequest = new Request("http://localhost:3000/");

function html(body = "<p>ok</p>", init: ResponseInit = {}) {
  return new Response(body, {
    ...init,
    headers: { "content-type": "text/html; charset=utf-8", ...(init.headers ?? {}) },
  });
}

describe("withSecurityHeaders", () => {
  it("adds the page-level headers and a report-only CSP on HTML", () => {
    const res = withSecurityHeaders(httpsRequest, html());
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("permissions-policy")).toContain("camera=()");
    expect(res.headers.get(CSP_HEADER)).toBe(buildCsp());
    // Report-only: the enforcing header must not be set yet.
    expect(res.headers.get("content-security-policy")).toBeNull();
  });

  it("keeps the CSP off JSON, images and the pixel, but still sets nosniff", () => {
    const json = withSecurityHeaders(httpsRequest, Response.json({ ok: true }));
    expect(json.headers.get("x-content-type-options")).toBe("nosniff");
    expect(json.headers.get(CSP_HEADER)).toBeNull();
    expect(json.headers.get("x-frame-options")).toBeNull();

    const gif = withSecurityHeaders(
      httpsRequest,
      new Response(new Uint8Array([71, 73, 70]), { headers: { "content-type": "image/gif" } }),
    );
    expect(gif.headers.get(CSP_HEADER)).toBeNull();
  });

  it("sets HSTS only over HTTPS, without includeSubDomains or preload", () => {
    const secure = withSecurityHeaders(httpsRequest, html());
    expect(secure.headers.get("strict-transport-security")).toBe(HSTS_VALUE);
    expect(HSTS_VALUE).not.toMatch(/includeSubDomains|preload/i);

    expect(withSecurityHeaders(httpRequest, html()).headers.get("strict-transport-security")).toBeNull();

    const proxied = new Request("http://internal/", { headers: { "x-forwarded-proto": "https" } });
    expect(withSecurityHeaders(proxied, html()).headers.get("strict-transport-security")).toBe(HSTS_VALUE);
  });

  it("never overrides a header the route already set", () => {
    const res = withSecurityHeaders(
      httpsRequest,
      html("x", { headers: { "x-frame-options": "DENY", "referrer-policy": "no-referrer" } }),
    );
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("keeps status, other headers and the body", async () => {
    const redirect = withSecurityHeaders(
      httpsRequest,
      new Response(null, { status: 302, headers: { location: "/en", vary: "Accept-Language" } }),
    );
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get("location")).toBe("/en");
    expect(redirect.headers.get("vary")).toBe("Accept-Language");

    const page = withSecurityHeaders(httpsRequest, html("<h1>Volka</h1>", { status: 404 }));
    expect(page.status).toBe(404);
    expect(await page.text()).toBe("<h1>Volka</h1>");
  });
});

describe("Content-Security-Policy", () => {
  const csp = buildCsp();
  const directive = (name: string) =>
    csp
      .split("; ")
      .find((part) => part.startsWith(`${name} `))
      ?.split(" ")
      .slice(1) ?? [];

  it("allows the third-party tools the site really loads", () => {
    expect(directive("script-src")).toEqual(
      expect.arrayContaining(["https://connect.facebook.net", "https://*.clarity.ms"]),
    );
    expect(directive("connect-src")).toEqual(
      expect.arrayContaining(["https://*.supabase.co", "wss://*.supabase.co", "https://www.facebook.com"]),
    );
    expect(directive("img-src")).toEqual(expect.arrayContaining(["https://*.supabase.co", "data:", "blob:"]));
    expect(directive("media-src")).toContain("https://*.supabase.co");
  });

  it("locks down framing, base URI, plugins and reports to our own endpoint", () => {
    expect(directive("frame-ancestors")).toEqual(["'self'"]);
    expect(directive("base-uri")).toEqual(["'self'"]);
    expect(directive("object-src")).toEqual(["'none'"]);
    expect(directive("report-uri")).toEqual([CSP_REPORT_PATH]);
  });

  it("does not allow eval, and leaves out upgrade-insecure-requests (ignored in report-only)", () => {
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });
});

describe("parseCspReports", () => {
  it("reads the legacy report-uri shape and drops the query string", () => {
    const reports = parseCspReports({
      "csp-report": {
        "document-uri": "https://volkastudio.com/journal?utm_source=x&email=a@b.c",
        "effective-directive": "script-src-elem",
        "blocked-uri": "https://scripts.clarity.ms/0.8/clarity.js",
        "source-file": "https://www.clarity.ms/tag/abc?x=1",
        disposition: "report",
      },
    });
    expect(reports).toEqual([
      {
        directive: "script-src-elem",
        blocked: "https://scripts.clarity.ms",
        source: "https://www.clarity.ms/tag/abc",
        page: "/journal",
        disposition: "report",
      },
    ]);
  });

  it("reads the Reporting API shape", () => {
    const reports = parseCspReports([
      {
        type: "csp-violation",
        body: {
          documentURL: "https://volkastudio.com/cases",
          effectiveDirective: "img-src",
          blockedURL: "https://i.ytimg.com/vi/x/hq.jpg",
          disposition: "report",
        },
      },
    ]);
    expect(reports[0]).toMatchObject({ directive: "img-src", blocked: "https://i.ytimg.com", page: "/cases" });
  });

  it("keeps keywords like inline as they are and ignores unusable payloads", () => {
    const [inline] = parseCspReports({
      "csp-report": { "effective-directive": "script-src-elem", "blocked-uri": "inline" },
    });
    expect(inline?.blocked).toBe("inline");

    expect(parseCspReports("nope")).toEqual([]);
    expect(parseCspReports(null)).toEqual([]);
    expect(parseCspReports({ "csp-report": {} })).toEqual([]);
  });

  it("reads at most five reports per request and truncates long fields", () => {
    const many = Array.from({ length: 20 }, () => ({
      type: "csp-violation",
      body: { effectiveDirective: "img-src", blockedURL: "x".repeat(1000) },
    }));
    const reports = parseCspReports(many);
    expect(reports).toHaveLength(5);
    expect(reports[0]!.blocked.length).toBeLessThanOrEqual(200);
  });
});

describe("noise and de-duplication", () => {
  const base = { directive: "script-src-elem", blocked: "inline", source: "", page: "/", disposition: "report" };

  it("ignores extensions and browser internals", () => {
    expect(isNoiseViolation({ ...base, source: "chrome-extension://abc/content.js" })).toBe(true);
    expect(isNoiseViolation({ ...base, blocked: "moz-extension" + ":" })).toBe(true);
    expect(isNoiseViolation({ ...base, source: "https://volkastudio.com/assets/app.js" })).toBe(false);
  });

  it("builds the same key for the same directive, blocked origin and page", () => {
    expect(violationKey(base)).toBe(violationKey({ ...base, source: "https://x.test/a.js" }));
    expect(violationKey(base)).not.toBe(violationKey({ ...base, page: "/journal" }));
  });
});
