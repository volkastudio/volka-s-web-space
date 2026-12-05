import { useSyncExternalStore } from "react";

// Visitor's choice about advertising cookies (the Meta Pixel). Stored in this browser only.
// Nothing advertising-related loads until the choice is "granted".

export type ConsentChoice = "granted" | "denied";

const STORAGE_KEY = "volka-ads-consent-v1";
const listeners = new Set<() => void>();

export function readConsent(): ConsentChoice | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

export function writeConsent(choice: ConsentChoice | null): void {
  try {
    if (choice === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // storage blocked: the choice lasts until the tab closes (kept below)
  }
  memoryChoice = choice;
  listeners.forEach((listener) => listener());
}

// Fallback for browsers where localStorage is blocked, so the banner still goes away.
let memoryChoice: ConsentChoice | null = null;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): ConsentChoice | null {
  return readConsent() ?? memoryChoice;
}

/** Current choice. `null` = not asked yet (also on the server, so the first paint matches). */
export function useAdsConsent(): ConsentChoice | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
