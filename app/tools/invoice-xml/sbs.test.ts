import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readInvoiceFile } from "./logic";
import type { Invoice } from "./model";
import { inSoles, needsSbsRate, readSbsTable, type SbsTable, sbsRateOn } from "./sbs";

const table: SbsTable = {
  through: "2026-12-07",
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
    ["2026-12-01", 3.473],
    ["2026-12-02", 3.476],
    ["2026-12-03", 3.477],
    ["2026-12-04", 3.477],
    ["2026-12-05", 3.478],
  ],
};

const sunat: [string, number][] = [
  ["2026-07-18", 3.408],
  ["2026-07-19", 3.408],
  ["2026-07-20", 3.408],
  ["2026-07-21", 3.408],
  ["2026-07-22", 3.403],
  ["2026-07-23", 3.404],
  ["2026-07-24", 3.404],
  ["2026-07-25", 3.411],
  ["2026-07-26", 3.411],
  ["2026-07-27", 3.411],
  ["2026-07-28", 3.411],
  ["2026-07-29", 3.411],
  ["2026-07-30", 3.411],
  ["2026-07-31", 3.399],
  ["2026-08-01", 3.4],
  ["2026-08-02", 3.4],
  ["2026-08-03", 3.4],
  ["2026-08-04", 3.402],
  ["2026-08-05", 3.394],
  ["2026-12-01", 3.473],
  ["2026-12-02", 3.476],
  ["2026-12-03", 3.477],
  ["2026-12-04", 3.477],
  ["2026-12-05", 3.478],
  ["2026-12-06", 3.478],
  ["2026-12-07", 3.478],
];

function invoiceOf(name: string): Invoice {
  const [entry] = readInvoiceFile(name, new Uint8Array(readFileSync(new URL(`./samples/${name}`, import.meta.url))));
  if (entry.result.kind !== "invoice") throw new Error(`${name} did not read as an invoice`);
  return entry.result.invoice;
}

describe("readSbsTable", () => {
  it("accepts the worker's table and sorts it by date", () => {
    expect(readSbsTable({ source: "BCRP", through: "2026-12-07", published: [["2026-12-05", 3.478], ["2026-12-04", 3.477]] })).toEqual({
      through: "2026-12-07",
      published: [
        ["2026-12-04", 3.477],
        ["2026-12-05", 3.478],
      ],
    });
  });

  it.each([
    ["nothing", null],
    ["an error", { error: "Upstream central bank feed temporarily unavailable" }],
    ["no rows", { through: "2026-12-07", published: [] }],
    ["a bad date", { through: "07/12/2026", published: [["2026-12-05", 3.478]] }],
    ["a rate written as text", { through: "2026-12-07", published: [["2026-12-05", "3.478"]] }],
    ["a rate of zero", { through: "2026-12-07", published: [["2026-12-05", 0]] }],
    ["a row with more values", { through: "2026-12-07", published: [["2026-12-05", 3.478, 3.47]] }],
  ])("rejects %s", (_, payload) => {
    expect(readSbsTable(payload)).toBeUndefined();
  });
});

describe("sbsRateOn", () => {
  it("gives the rate SUNAT lists for each day, weekends and holidays included", () => {
    for (const [date, rate] of sunat) expect(sbsRateOn(table, date), date).toMatchObject({ rate });
    expect(sbsRateOn(table, "2026-07-29")).toEqual({ rate: 3.411, published: "2026-07-25" });
    expect(sbsRateOn(table, "2026-12-07")).toEqual({ rate: 3.478, published: "2026-12-05" });
  });

  it("waits for the next rate and says when there is none before the date", () => {
    expect(sbsRateOn(table, "2026-12-08")).toBe("later");
    expect(sbsRateOn(table, "2027-01-15")).toBe("later");
    expect(sbsRateOn(table, "2026-07-17")).toBe("missing");
  });
});

describe("needsSbsRate", () => {
  const factura = invoiceOf("pe-factura.xml");
  const dollars = { ...factura, currency: "USD" };

  it("asks for the rate only for Peruvian invoices and receipts in dollars with a date", () => {
    expect(needsSbsRate(dollars)).toBe(true);
    expect(needsSbsRate({ ...invoiceOf("pe-boleta.xml"), currency: "USD" })).toBe(true);
    expect(needsSbsRate(factura)).toBe(false);
    expect(needsSbsRate({ ...invoiceOf("pe-nota-credito.xml"), currency: "USD" })).toBe(false);
    expect(needsSbsRate({ ...dollars, country: "EC" })).toBe(false);
    expect(needsSbsRate({ ...dollars, issued: undefined })).toBe(false);
    expect(needsSbsRate({ ...dollars, issued: "18/11/2026" })).toBe(false);
  });
});

describe("inSoles", () => {
  it("rounds to cents, halves up", () => {
    expect(inSoles(2737.6, 3.478)).toBe(9521.37);
    expect(inSoles(310.5, 3.75)).toBe(1164.38);
    expect(inSoles(1.005, 1)).toBe(1.01);
    expect(inSoles(0.1, 3)).toBe(0.3);
    expect(inSoles(12345678.91, 3.478)).toBe(42938271.25);
  });
});

describe("loadSbsTable", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("asks the site once and keeps the table", async () => {
    const fetch = vi.fn(async () => Response.json({ source: "BCRP", ...table }));
    vi.stubGlobal("fetch", fetch);
    const { loadSbsTable } = await import("./sbs");
    const [first, second] = await Promise.all([loadSbsTable(), loadSbsTable()]);
    expect(first).toEqual(table);
    expect(second).toBe(first);
    expect(await loadSbsTable()).toBe(first);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("/api/fx?mode=sbs");
  });

  it("gives up without keeping anything when the answer is not the table", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("<html>Un momento…</html>", { status: 200, headers: { "Content-Type": "text/html" } }))
      .mockResolvedValueOnce(Response.json({ error: "Upstream central bank feed temporarily unavailable" }, { status: 502 }))
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(Response.json(table));
    vi.stubGlobal("fetch", fetch);
    const { loadSbsTable } = await import("./sbs");
    expect(await loadSbsTable()).toBeNull();
    expect(await loadSbsTable()).toBeNull();
    expect(await loadSbsTable()).toBeNull();
    expect(await loadSbsTable()).toEqual(table);
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});
