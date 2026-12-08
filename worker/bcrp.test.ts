import { afterEach, describe, expect, test, vi } from "vitest";
import { nextWeekday, parseBcrpDate, sbsTable, shiftDate } from "./bcrp";
import worker from "./index";

const july = [
  ["17.Jul.26", "3.408"],
  ["20.Jul.26", "3.408"],
  ["21.Jul.26", "3.403"],
  ["22.Jul.26", "3.404"],
  ["23.Jul.26", "n.d."],
  ["24.Jul.26", "3.411"],
  ["27.Jul.26", "n.d."],
  ["28.Jul.26", "n.d."],
  ["29.Jul.26", "n.d."],
  ["30.Jul.26", "3.399"],
  ["31.Jul.26", "3.4"],
  ["03.Ago.26", "3.402"],
  ["04.Ago.26", "3.394"],
];

const december = [
  ["30.Nov.26", "3.473"],
  ["01.Dic.26", "3.476"],
  ["02.Dic.26", "3.477"],
  ["03.Dic.26", "3.477"],
  ["04.Dic.26", "3.478"],
  ["07.Dic.26", "n.d."],
  ["08.Dic.26", "n.d."],
];

function bcrp(rows: string[][]) {
  return {
    config: { title: "Tipo de cambio", series: [{ name: "Tipo de cambio - TC Sistema bancario SBS (S/ por US$) - Venta", dec: "3" }] },
    periods: rows.map(([name, value]) => ({ name, values: [value] })),
  };
}

function memoryCache() {
  const stored = new Map<string, string>();
  return {
    stored,
    get: vi.fn(async (key: string) => stored.get(key) ?? null),
    put: vi.fn(async (key: string, value: string) => void stored.set(key, value)),
  };
}

function ask(cache: ReturnType<typeof memoryCache>) {
  const env = { ASSETS: { fetch: async () => new Response("", { status: 404 }) }, FX_CACHE: cache };
  return worker.fetch(new Request("https://frikit.app/api/fx?mode=sbs"), env, { waitUntil: () => undefined });
}

describe("BCRP dates", () => {
  test("reads BCRP's Spanish day names", () => {
    expect(parseBcrpDate("04.Dic.26")).toBe("2026-12-04");
    expect(parseBcrpDate("16.Nov.26")).toBe("2026-11-16");
    expect(parseBcrpDate("01.Set.26")).toBe("2026-09-01");
    expect(parseBcrpDate("5.Ene.2015")).toBe("2015-01-05");
    expect(parseBcrpDate("Dic.2026")).toBeNull();
    expect(parseBcrpDate("04.Foo.26")).toBeNull();
  });

  test("moves across months, years and weekends", () => {
    expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDate("2028-03-01", -1)).toBe("2028-02-29");
    expect(nextWeekday("2026-12-04")).toBe("2026-12-07");
    expect(nextWeekday("2026-12-05")).toBe("2026-12-07");
    expect(nextWeekday("2026-12-07")).toBe("2026-12-08");
  });
});

describe("sbsTable", () => {
  test("dates each closing rate the day SUNAT publishes it and skips days without one", () => {
    expect(sbsTable(bcrp(july).periods)).toEqual({
      source: "BCRP PD04640PD (TC Sistema bancario SBS, venta)",
      through: "2026-08-05",
      published: [
        ["2026-07-18", 3.408],
        ["2026-07-21", 3.408],
        ["2026-07-22", 3.403],
        ["2026-07-23", 3.404],
        ["2026-07-25", 3.411],
        ["2026-07-31", 3.399],
        ["2026-08-01", 3.4],
        ["2026-08-04", 3.402],
        ["2026-08-05", 3.394],
      ],
    });
  });

  test("stops at the first weekday after the last closing rate it has", () => {
    const table = sbsTable(bcrp([...december].reverse()).periods);
    expect(table?.through).toBe("2026-12-07");
    expect(table?.published.at(0)).toEqual(["2026-12-01", 3.473]);
    expect(table?.published.at(-1)).toEqual(["2026-12-05", 3.478]);
  });

  test("gives nothing when BCRP has no rate", () => {
    expect(sbsTable(bcrp([["07.Dic.26", "n.d."]]).periods)).toBeNull();
    expect(sbsTable([{ name: "07.Dic.26" }, { name: "08.Dic.26", values: ["-1"] }])).toBeNull();
    expect(sbsTable([])).toBeNull();
  });
});

describe("/api/fx?mode=sbs", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("fetches the whole SBS series once and serves it from the cache", async () => {
    const upstream = vi.fn(async (_url: string) => Response.json(bcrp([...july, ...december])));
    vi.stubGlobal("fetch", upstream);
    const cache = memoryCache();
    const first = await ask(cache);
    expect(first.status).toBe(200);
    expect(first.headers.get("X-FX-Cache")).toBe("MISS");
    expect(first.headers.get("Cache-Control")).toBe("public, max-age=3600, stale-while-revalidate=7200");
    const body = await first.json();
    expect(body).toMatchObject({ through: "2026-12-07", published: expect.arrayContaining([["2026-12-05", 3.478]]) });
    expect(upstream).toHaveBeenCalledTimes(1);
    expect(upstream.mock.calls[0][0]).toMatch(/^https:\/\/estadisticas\.bcrp\.gob\.pe\/estadisticas\/series\/api\/PD04640PD\/json\/2015-01-01\/\d{4}-\d{2}-\d{2}$/);
    expect(cache.put).toHaveBeenCalledWith("fx:sbs:v1", JSON.stringify(body), { expirationTtl: 14400 });
    const second = await ask(cache);
    expect(second.headers.get("X-FX-Cache")).toBe("KV-HIT");
    expect(await second.json()).toEqual(body);
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  test("answers 502 and caches nothing when BCRP sends a page or no rates", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response("<html><title>Un momento</title></html>", { headers: { "Content-Type": "text/html" } }))
        .mockResolvedValueOnce(Response.json(bcrp([["07.Dic.26", "n.d."]])))
        .mockResolvedValueOnce(new Response("", { status: 503 })),
    );
    const cache = memoryCache();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await ask(cache);
      expect(response.status).toBe(502);
      expect(await response.json()).toEqual({ error: "Upstream central bank feed temporarily unavailable" });
    }
    expect(cache.put).not.toHaveBeenCalled();
  });
});
