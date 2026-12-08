import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, test } from "vitest";
import { firstSummaryDay, handleUsage, readUsage, summarize, type UsageCache, type UsageDatabase } from "./usage";

const schema = readFileSync(new URL("./usage.sql", import.meta.url), "utf8");

function sqliteDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(schema);
  const database: UsageDatabase = {
    prepare: (query) => ({
      bind: (...values) => ({
        run: async () => sqlite.prepare(query).run(...(values as string[])),
        all: async () => ({ results: sqlite.prepare(query).all(...(values as string[])) }),
      }),
    }),
  };
  return { sqlite, database };
}

function beacon(body: string, init: RequestInit & { country?: string } = {}) {
  const request = new Request("https://frikit.app/api/uso", { method: "POST", body, ...init });
  if (init.country) Object.defineProperty(request, "cf", { value: { country: init.country } });
  return request;
}

function waiter() {
  const pending: Promise<unknown>[] = [];
  return { pending, waitUntil: (promise: Promise<unknown>) => void pending.push(promise) };
}

describe("usage beacons", () => {
  test("reads only known events, tool ids and languages", () => {
    expect(readUsage('{"event":"use","tool":"pdf-merge","lang":"es"}')).toEqual({ event: "use", tool: "pdf-merge", lang: "es" });
    expect(readUsage('{"event":"vote-no","tool":"ruc","lang":"pt"}')).toEqual({ event: "vote-no", tool: "ruc", lang: "pt" });
    expect(readUsage('{"event":"ask","tool":"ruc","lang":"es"}')).toBeNull();
    expect(readUsage('{"event":"use","tool":"<script>","lang":"es"}')).toBeNull();
    expect(readUsage('{"event":"use","tool":"ruc","lang":"fr"}')).toBeNull();
    expect(readUsage("not json")).toBeNull();
    expect(readUsage("null")).toBeNull();
  });

  test("adds one per day, tool, event, language and country", async () => {
    const { sqlite, database } = sqliteDatabase();
    const now = new Date("2026-12-07T15:00:00Z");
    for (const country of ["PE", "PE", "MX"]) {
      const wait = waiter();
      const response = await handleUsage(beacon('{"event":"use","tool":"ruc","lang":"es"}', { country }), database, wait, now);
      expect(response.status).toBe(204);
      await Promise.all(wait.pending);
    }
    expect(sqlite.prepare("SELECT day, tool, event, lang, country, hits FROM usage ORDER BY country").all()).toEqual([
      { day: "2026-12-07", tool: "ruc", event: "use", lang: "es", country: "MX", hits: 1 },
      { day: "2026-12-07", tool: "ruc", event: "use", lang: "es", country: "PE", hits: 2 },
    ]);
  });

  test("turns away other sites, other methods, junk and big bodies without writing", async () => {
    const { sqlite, database } = sqliteDatabase();
    const wait = waiter();
    const valid = '{"event":"view","tool":"ruc","lang":"es"}';
    expect((await handleUsage(new Request("https://frikit.app/api/uso", { method: "PUT", body: valid }), database, wait)).status).toBe(405);
    expect((await handleUsage(beacon(valid, { headers: { Origin: "https://example.com" } }), database, wait)).status).toBe(403);
    expect((await handleUsage(beacon("x".repeat(301)), database, wait)).status).toBe(413);
    expect((await handleUsage(beacon('{"event":"view"}'), database, wait)).status).toBe(400);
    expect(wait.pending).toHaveLength(0);
    expect(sqlite.prepare("SELECT COUNT(*) AS rows FROM usage").get()).toEqual({ rows: 0 });
  });

  test("answers the same when the database is not connected yet", async () => {
    const wait = waiter();
    expect((await handleUsage(beacon('{"event":"view","tool":"ruc","lang":"es"}'), undefined, wait)).status).toBe(204);
    expect(wait.pending).toHaveLength(0);
  });
});

function memoryCache() {
  const stored = new Map<string, Response>();
  const cache: UsageCache = {
    match: async (request) => stored.get(request.url)?.clone(),
    put: async (request, response) => void stored.set(request.url, response),
  };
  return { stored, cache };
}

describe("usage summary", () => {
  const now = new Date("2026-12-07T15:00:00Z");

  function fill(sqlite: DatabaseSync) {
    const insert = sqlite.prepare("INSERT INTO usage (day, tool, event, lang, country, hits) VALUES (?, ?, ?, ?, ?, ?)");
    insert.run("2026-12-07", "ruc", "use", "es", "PE", 5);
    insert.run("2026-12-01", "ruc", "use", "pt", "BR", 2);
    insert.run("2026-11-08", "pdf-merge", "use", "es", "MX", 3);
    insert.run("2026-11-07", "pdf-merge", "use", "es", "MX", 100);
    insert.run("2026-12-07", "pdf-merge", "view", "es", "MX", 40);
    insert.run("2026-12-07", "qr-code", "vote-yes", "en", "", 7);
  }

  test("starts 29 days before today so the window holds 30 days", () => {
    expect(firstSummaryDay(now)).toBe("2026-11-08");
    expect(firstSummaryDay(new Date("2026-03-01T00:30:00Z"))).toBe("2026-01-31");
  });

  test("adds only uses from the last 30 days, per tool", async () => {
    const { sqlite, database } = sqliteDatabase();
    fill(sqlite);
    const response = await handleUsage(new Request("https://frikit.app/api/uso"), database, waiter(), now);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600");
    expect(await response.json()).toEqual({ days: 30, since: "2026-11-08", uses: 10, tools: { ruc: 7, "pdf-merge": 3 } });
  });

  test("skips rows that are not counts of a tool", () => {
    expect(
      summarize(
        [{ tool: "ruc", hits: 2 }, { tool: "<b>", hits: 9 }, { tool: "qr-code", hits: -1 }, { tool: "qr-code", hits: 1.5 }, null, "x"],
        "2026-11-08",
      ),
    ).toEqual({ days: 30, since: "2026-11-08", uses: 2, tools: { ruc: 2 } });
  });

  test("keeps the answer for an hour in the edge cache, whatever the query string", async () => {
    const { sqlite, database } = sqliteDatabase();
    fill(sqlite);
    const { stored, cache } = memoryCache();
    const first = waiter();
    await handleUsage(new Request("https://frikit.app/api/uso?x=1"), database, first, now, cache);
    await Promise.all(first.pending);
    expect([...stored.keys()]).toEqual(["https://frikit.app/api/uso"]);
    sqlite.exec("DELETE FROM usage");
    const again = await handleUsage(new Request("https://frikit.app/api/uso"), database, waiter(), now, cache);
    expect((await again.json()).uses).toBe(10);
  });

  test("says nothing when the database is missing or fails", async () => {
    expect((await handleUsage(new Request("https://frikit.app/api/uso"), undefined, waiter(), now)).status).toBe(404);
    const broken: UsageDatabase = {
      prepare: () => ({ bind: () => ({ run: async () => undefined, all: async () => Promise.reject(new Error("down")) }) }),
    };
    expect((await handleUsage(new Request("https://frikit.app/api/uso"), broken, waiter(), now)).status).toBe(503);
  });
});
