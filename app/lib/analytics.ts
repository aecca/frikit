import type { Lang } from "./paths";
import type { ToolId } from "./types";

const askMissStorageKey = "frikit:ask-misses";
const maxStoredMisses = 30;
const endpoint: string | undefined = import.meta.env.VITE_ANALYTICS_ENDPOINT;

const sentMisses = new Set<string>();

export type UnmatchedAskRecord = {
  query: string;
  lang: Lang;
  count: number;
  lastSeen: number;
};

/**
 * Strips potential PII (emails, URLs, file paths, long digit strings such as RUC/DNI/CPF/phones)
 * before storing or beaconing an unmatched Ask query.
 */
export function sanitizeAskQuery(raw: string): string | null {
  const cleaned = raw
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\S+@\S+\.\S+/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/(?:[a-z]:)?(?:\/|\\)[\w./\\-]+/g, " ")
    .replace(/\b\d{6,}\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length < 3 || cleaned.length > 80) return null;
  if (!/[a-z\u00C0-\u024F]{2,}/.test(cleaned)) return null;
  return cleaned;
}

function trackingAllowed() {
  if (typeof navigator === "undefined") return false;
  return navigator.doNotTrack !== "1";
}

function sendCookieFreeBeacon(payload: Record<string, string>) {
  if (!endpoint || !trackingAllowed()) return;
  try {
    const body = JSON.stringify(payload);
    if (typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon(endpoint, new Blob([body], { type: "text/plain;charset=utf-8" }));
    }
  } catch {
    // Telemetry is best-effort and must never interfere with tool usage.
  }
}

export function readUnmatchedAsks(): UnmatchedAskRecord[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(askMissStorageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UnmatchedAskRecord[]) : [];
  } catch {
    return [];
  }
}

export function clearUnmatchedAsks() {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(askMissStorageKey);
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

export function recordUnmatchedAsk(rawQuery: string, lang: Lang): string | null {
  const query = sanitizeAskQuery(rawQuery);
  if (!query) return null;
  const dedupeKey = `${lang}:${query}`;
  if (sentMisses.has(dedupeKey)) return query;
  sentMisses.add(dedupeKey);

  if (typeof localStorage !== "undefined") {
    try {
      const list = readUnmatchedAsks();
      const existing = list.find((item) => item.query === query && item.lang === lang);
      const next = existing
        ? list.map((item) =>
            item.query === query && item.lang === lang ? { ...item, count: item.count + 1, lastSeen: Date.now() } : item,
          )
        : [{ query, lang, count: 1, lastSeen: Date.now() }, ...list].slice(0, maxStoredMisses);
      localStorage.setItem(askMissStorageKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota / private mode failures.
    }
  }

  sendCookieFreeBeacon({ type: "ask_miss", lang, q: query });
  return query;
}

export function recordToolView(tool: ToolId, lang: Lang) {
  sendCookieFreeBeacon({ type: "tool", lang, tool });
}

export function recordToolFeedback(tool: ToolId, lang: Lang, vote: "yes" | "no") {
  sendCookieFreeBeacon({ type: "feedback", lang, tool, vote });
}

export function resetAnalyticsSessionForTests() {
  sentMisses.clear();
}
