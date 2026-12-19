import * as React from "react";
import { useLocation } from "@tanstack/react-router";
import { track } from "./tracker";

const LOCALE_PREFIX = /^\/en(?=\/|$)/;
const START_PATH = /^\/(?:en\/)?(?:start|demarrer)(?:\/|$)/;
const WHATSAPP_HOST = /(^|\.)(wa\.me|whatsapp\.com)$/i;
// Articles and case studies measure their own reading (use-read-tracking.ts)
const READ_TRACKED_PATH = /^\/(?:en\/)?(?:journal|cases)\/[^/]+/;
const SALES_PATH = /^\/(?:en\/)?(?:sales|tools)\//;

type EntityType = "post" | "case" | "sales" | "audit" | "general";

/** Works out what a page is about. The /en prefix is ignored so English pages count like French ones. */
function entityFromPath(path: string): { entityType: EntityType; entityId: string | undefined } {
  const bare = path.replace(LOCALE_PREFIX, "") || "/";
  const slug = (prefix: RegExp) => bare.replace(prefix, "").replace(/\/$/, "") || undefined;

  if (bare.startsWith("/journal/")) return { entityType: "post", entityId: slug(/^\/journal\//) };
  if (bare.startsWith("/cases/")) return { entityType: "case", entityId: slug(/^\/cases\//) };
  if (bare.startsWith("/sales/") || bare.startsWith("/tools/")) {
    return { entityType: "sales", entityId: slug(/^\/(sales|tools)\//) };
  }
  if (bare.startsWith("/audit")) return { entityType: "audit", entityId: undefined };
  return { entityType: "general", entityId: undefined };
}

/**
 * Root page tracking hook: fires a single `pageview` event when route transitions complete.
 * Automatically excludes /admin/* routes.
 */
export function usePageTracking(): void {
  const location = useLocation();
  const lastTrackedPathRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const path = location.pathname;

    // Skip if path is in admin or already tracked for this navigation
    if (path.startsWith("/admin") || lastTrackedPathRef.current === path) {
      return;
    }

    const record = () => {
      lastTrackedPathRef.current = path;
      const { entityType, entityId } = entityFromPath(path);
      track("pageview", { path, entityType, entityId });
    };

    // A page the browser prepares in the background (speculation rules) is not a visit yet: count
    // it only when the visitor actually opens it.
    if ((document as Document & { prerendering?: boolean }).prerendering) {
      document.addEventListener("prerenderingchange", record, { once: true });
      return () => document.removeEventListener("prerenderingchange", record);
    }

    record();
    return undefined;
  }, [location.pathname]);

  // Time on page and how far the visitor scrolled, for every page except articles and case studies
  React.useEffect(() => {
    const path = location.pathname;
    if (path.startsWith("/admin") || READ_TRACKED_PATH.test(path)) return;

    let visibleMs = 0;
    let visibleSince: number | null = document.visibilityState === "visible" ? Date.now() : null;
    let maxScroll = 0;

    const flushVisible = () => {
      if (visibleSince !== null) {
        const now = Date.now();
        visibleMs += now - visibleSince;
        visibleSince = now;
      }
    };

    const onScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable <= 0) return;
      const depth = Math.min(100, Math.max(0, Math.round((window.scrollY / scrollable) * 100)));
      if (depth > maxScroll) maxScroll = depth;
    };

    // Sends what was measured and starts again from zero, so sending twice never double counts
    const send = () => {
      flushVisible();
      const seconds = Math.min(3600, Math.round(visibleMs / 1000));
      if (seconds < 1 && maxScroll === 0) return;
      const { entityType, entityId } = entityFromPath(path);
      track("engagement", {
        path,
        entityType,
        entityId,
        durationSeconds: seconds,
        scrollDepth: maxScroll,
      });
      visibleMs = 0;
      maxScroll = 0;
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        send();
        visibleSince = null;
      } else {
        visibleSince = Date.now();
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", send);
    onScroll();

    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", send);
      send();
    };
  }, [location.pathname]);

  // Link clicks that matter, recorded for every page without wiring each button by hand.
  // Only the link text and the destination site are kept: never the full address, which can hold
  // a phone number (WhatsApp) or an email address.
  React.useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      const raw = anchor.getAttribute("href") ?? "";
      const from = window.location.pathname;
      if (from.startsWith("/admin")) return;
      const label = (anchor.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 60);

      if (raw.startsWith("mailto:") || raw.startsWith("tel:")) {
        track("contact_click", {
          metadata: { kind: raw.startsWith("mailto:") ? "email" : "phone", from, label },
        });
        return;
      }

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.origin);
      } catch {
        return;
      }

      if (WHATSAPP_HOST.test(url.hostname)) {
        track("whatsapp_click", { metadata: { from, label } });
        return;
      }

      if (url.origin === window.location.origin) {
        if (START_PATH.test(url.pathname)) {
          track("cta_start_click", { metadata: { from, label } });
        }
        return;
      }

      // Product pages record their own checkout clicks (sales_outbound)
      if (SALES_PATH.test(from)) return;
      track("outbound_click", { metadata: { host: url.hostname, from, label } });
    };

    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);
}
