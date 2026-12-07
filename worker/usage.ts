export interface UsageDatabase {
  prepare(query: string): { bind(...values: unknown[]): { run(): Promise<unknown> } };
}

export interface Waiter {
  waitUntil(promise: Promise<unknown>): void;
}

export type Usage = { event: string; tool: string; lang: string };

const events = new Set(["view", "use", "vote-yes", "vote-no"]);
const langs = new Set(["es", "pt", "en"]);
const toolId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const largestBody = 300;

export const countUsage =
  "INSERT INTO usage (day, tool, event, lang, country, hits) VALUES (?1, ?2, ?3, ?4, ?5, 1) ON CONFLICT (day, tool, event, lang, country) DO UPDATE SET hits = hits + 1";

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

export async function handleUsage(request: Request, database: UsageDatabase | undefined, waiter: Waiter, now = new Date()) {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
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
