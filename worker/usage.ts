export interface UsageDatabase {
  prepare(query: string): { bind(...values: unknown[]): { run(): Promise<unknown>; all(): Promise<{ results: unknown[] }> } };
}

export interface UsageCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

export interface Waiter {
  waitUntil(promise: Promise<unknown>): void;
}

export type UsageSummary = { days: number; since: string; uses: number; tools: Record<string, number> };

export type Usage = { event: string; tool: string; lang: string };

const events = new Set(["view", "use", "vote-yes", "vote-no"]);
const langs = new Set(["es", "pt", "en"]);
const toolId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const largestBody = 300;

export const summaryDays = 30;
const summaryAge = 3600;

export const countUsage =
  "INSERT INTO usage (day, tool, event, lang, country, hits) VALUES (?1, ?2, ?3, ?4, ?5, 1) ON CONFLICT (day, tool, event, lang, country) DO UPDATE SET hits = hits + 1";

export const sumUses = "SELECT tool, SUM(hits) AS hits FROM usage WHERE day >= ?1 AND event = 'use' GROUP BY tool";

export function firstSummaryDay(now: Date) {
  const first = new Date(now);
  first.setUTCDate(first.getUTCDate() - (summaryDays - 1));
  return first.toISOString().slice(0, 10);
}

export function summarize(rows: unknown[], since: string): UsageSummary {
  const tools: Record<string, number> = {};
  let uses = 0;
  for (const row of rows) {
    if (typeof row !== "object" || row === null) continue;
    const { tool, hits } = row as Record<string, unknown>;
    if (typeof tool !== "string" || tool.length > 40 || !toolId.test(tool)) continue;
    if (typeof hits !== "number" || !Number.isSafeInteger(hits) || hits <= 0) continue;
    tools[tool] = hits;
    uses += hits;
  }
  return { days: summaryDays, since, uses, tools };
}

export function readUsage(body: string): Usage | null {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { event, tool, lang } = value as Record<string, unknown>;
  if (typeof event !== "string" || !events.has(event)) return null;
  if (typeof tool !== "string" || tool.length > 40 || !toolId.test(tool)) return null;
  if (typeof lang !== "string" || !langs.has(lang)) return null;
  return { event, tool, lang };
}

function countryOf(request: Request) {
  const country = (request as Request & { cf?: { country?: unknown } }).cf?.country;
  return typeof country === "string" && /^[A-Z0-9]{2}$/.test(country) ? country : "";
}

async function usageSummary(request: Request, database: UsageDatabase | undefined, waiter: Waiter, now: Date, cache?: UsageCache) {
  if (!database) return new Response(null, { status: 404 });
  const key = new Request(new URL("/api/uso", request.url));
  const cached = await cache?.match(key).catch(() => undefined);
  if (cached) return cached;
  const since = firstSummaryDay(now);
  let rows: unknown[];
  try {
    rows = (await database.prepare(sumUses).bind(since).all()).results;
  } catch {
    return new Response(null, { status: 503 });
  }
  const response = new Response(JSON.stringify(summarize(rows, since)), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${summaryAge}`,
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
  if (cache) waiter.waitUntil(cache.put(key, response.clone()).catch(() => undefined));
  return response;
}

export async function handleUsage(request: Request, database: UsageDatabase | undefined, waiter: Waiter, now = new Date(), cache?: UsageCache) {
  if (request.method === "GET") return usageSummary(request, database, waiter, now, cache);
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return new Response(null, { status: 403 });
  if (Number(request.headers.get("Content-Length") ?? 0) > largestBody) return new Response(null, { status: 413 });
  const body = await request.text();
  if (body.length > largestBody) return new Response(null, { status: 413 });
  const usage = readUsage(body);
  if (!usage) return new Response(null, { status: 400 });
  if (database) {
    const day = now.toISOString().slice(0, 10);
    const write = database.prepare(countUsage).bind(day, usage.tool, usage.event, usage.lang, countryOf(request)).run();
    waiter.waitUntil(write.catch(() => undefined));
  }
  return new Response(null, { status: 204 });
}
