import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, test } from "vitest";
import { handleUsage, readUsage, type UsageDatabase } from "./usage";

const schema = readFileSync(new URL("./usage.sql", import.meta.url), "utf8");

function sqliteDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(schema);
  const database: UsageDatabase = {
    prepare: (query) => ({
      bind: (...values) => ({ run: async () => sqlite.prepare(query).run(...(values as string[])) }),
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
    expect((await handleUsage(new Request("https://frikit.app/api/uso"), database, wait)).status).toBe(405);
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
