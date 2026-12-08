import { useEffect, useState } from "react";
import { isToolId } from "./registry";
import type { ToolId } from "./types";

export type UsageSummary = { days: number; uses: number; tools: Partial<Record<ToolId, number>> };

export const shownSiteUses = 1000;

export const shownToolUses = 100;

const endpoint = import.meta.env.PROD ? "/api/uso" : undefined;

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function readUsageSummary(raw: unknown): UsageSummary | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { days, uses, tools } = raw as Record<string, unknown>;
  if (!isCount(days) || days === 0 || !isCount(uses) || typeof tools !== "object" || tools === null) return null;
  const counts: Partial<Record<ToolId, number>> = {};
  for (const [id, count] of Object.entries(tools)) {
    if (isToolId(id) && isCount(count) && count > 0) counts[id] = count;
  }
  return { days, uses, tools: counts };
}

let pending: Promise<UsageSummary | null> | undefined;

export function loadUsageSummary(): Promise<UsageSummary | null> {
  if (!endpoint) return Promise.resolve(null);
  pending ??= fetch(endpoint)
    .then((response) => (response.ok ? response.json() : null))
    .then(readUsageSummary)
    .catch(() => null);
  return pending;
}

export function useUsageSummary() {
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  useEffect(() => {
    let active = true;
    void loadUsageSummary().then((next) => {
      if (active) setSummary(next);
    });
    return () => {
      active = false;
    };
  }, []);
  return summary;
}
