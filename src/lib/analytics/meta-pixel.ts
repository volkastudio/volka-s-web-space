// Meta (Facebook) Pixel, loaded only after the visitor accepts advertising cookies.
// The Purchase event is sent by Chariow itself (set the Pixel ID in Chariow); this file covers
// what happens on our own pages: PageView, ViewContent and InitiateCheckout.

type FbqFunction = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  loaded: boolean;
  version: string;
  push: unknown;
};

declare global {
  interface Window {
    fbq?: FbqFunction;
    _fbq?: FbqFunction;
  }
}

function validPixelId(value: unknown): string {
  return typeof value === "string" && /^\d{8,20}$/.test(value.trim()) ? value.trim() : "";
}

/**
 * The Pixel ID: the one saved in the back office (Suivi & intégrations) first, then the optional
 * VITE_META_PIXEL_ID environment variable. Empty = Pixel switched off.
 */
export function resolveMetaPixelId(stored?: unknown): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return validPixelId(stored) || validPixelId(env?.["VITE_META_PIXEL_ID"]);
}

/** Loads the Pixel once. Safe to call again. Does nothing outside the browser. */
export function loadMetaPixel(pixelId: string): void {
  if (typeof window === "undefined" || !pixelId) return;
  if (window.fbq) return;

  const stub = function (...args: unknown[]) {
    if (stub.callMethod) stub.callMethod(...args);
    else stub.queue.push(args);
  } as FbqFunction;
  stub.push = stub;
  stub.loaded = true;
  stub.version = "2.0";
  stub.queue = [];
  window.fbq = stub;
  window._fbq = stub;

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);

  stub("init", pixelId);
}

/** Sends a standard event. Does nothing when the Pixel is not loaded (no consent, no ID). */
export function trackPixel(
  event: "PageView" | "ViewContent" | "InitiateCheckout" | "Lead",
  params?: Record<string, unknown>,
  eventId?: string,
): void {
  if (typeof window === "undefined" || typeof window.fbq !== "function") return;
  if (eventId) window.fbq("track", event, params ?? {}, { eventID: eventId });
  else if (params) window.fbq("track", event, params);
  else window.fbq("track", event);
}
