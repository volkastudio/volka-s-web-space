// Microsoft Clarity (heatmaps and session recordings), loaded only after the visitor accepts cookies
// in the banner. Clarity sets its own cookies (_clck, _clsk) and records anonymised visits, so
// nothing is requested from clarity.ms before the "granted" choice.

type ClarityFunction = ((...args: unknown[]) => void) & { q?: unknown[][] };

declare global {
  interface Window {
    clarity?: ClarityFunction;
  }
}

function validClarityId(value: unknown): string {
  return typeof value === "string" && /^[a-z0-9]{6,16}$/i.test(value.trim()) ? value.trim() : "";
}

/**
 * The Clarity project ID: the one saved in the back office (Suivi & intégrations) first, then the
 * optional VITE_CLARITY_PROJECT_ID environment variable. Empty = Clarity switched off.
 */
export function resolveClarityId(stored?: unknown): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  return validClarityId(stored) || validClarityId(env?.["VITE_CLARITY_PROJECT_ID"]);
}

export function isValidClarityId(value: string): boolean {
  return validClarityId(value) !== "";
}

/** Loads Clarity once and tells it the visitor accepted cookies. Safe to call again. */
export function loadClarity(projectId: string): void {
  if (typeof window === "undefined" || !projectId) return;
  if (window.clarity) return;

  const stub: ClarityFunction = function (...args: unknown[]) {
    (stub.q = stub.q ?? []).push(args);
  };
  window.clarity = stub;

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${encodeURIComponent(projectId)}`;
  document.head.appendChild(script);

  // Consent signal (required by Clarity for visitors in Europe, the UK and Switzerland).
  stub("consentv2", { ad_Storage: "granted", analytics_Storage: "granted" });
}
