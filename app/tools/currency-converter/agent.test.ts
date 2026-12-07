import { afterEach, describe, expect, it, vi } from "vitest";
import es from "~/i18n/es";
import { agentTools } from "./agent";

const [convert] = agentTools("es", es);
const signal = new AbortController().signal;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("convert_currency", () => {
  it("is one read-only tool", () => {
    expect(agentTools("es", es).map((tool) => tool.name)).toEqual(["convert_currency"]);
    expect(convert.readOnly).toBe(true);
    expect(convert.input).toMatchObject({ required: ["amount", "from", "to"] });
  });

  it("rejects input it can't read", async () => {
    expect(await convert.run({ amount: "cien", from: "USD", to: "PEN" }, signal)).toEqual({
      error: "Send a numeric amount and 3-letter from/to currency codes.",
    });
  });

  it("marks saved rates as saved when today's can't be loaded", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 502 })));
    expect(await convert.run({ amount: 100, from: "usd", to: "pen" }, signal)).toEqual({
      amount: 100,
      from: "USD",
      to: "PEN",
      converted: 344,
      rate: 3.44,
      quote: "mid",
      rates: [{ currency: "PEN", per_usd: 3.44, source: "saved rate, today's could not be loaded", date: "2026-12-04" }],
    });
    expect(await convert.run({ amount: 100, from: "USD", to: "ARS", argentina_rate: "blue" }, signal)).toEqual({ error: "No rate available for ARS." });
  });

  it("uses today's quotes with their source and date", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          updatedAt: "2026-12-05T00:02:31.000Z",
          rates: { USD: 1, EUR: 0.915 },
          official: { ars: [{ casa: "blue", buy: 1640, sell: 1660, updatedAt: "2026-12-04T18:05:00.000Z" }] },
        }),
      ),
    );
    expect(await convert.run({ amount: 100, from: "USD", to: "ARS", quote: "sell", argentina_rate: "blue" }, signal)).toEqual({
      amount: 100,
      from: "USD",
      to: "ARS",
      converted: 166000,
      rate: 1660,
      quote: "sell",
      argentina_rate: "blue",
      rates: [{ currency: "ARS", per_usd: 1650, buy: 1640, sell: 1660, source: "dolarapi.com", date: "2026-12-04" }],
    });
    expect(await convert.run({ amount: 10, from: "EUR", to: "USD" }, signal)).toMatchObject({
      converted: 10.929,
      rates: [{ currency: "EUR", per_usd: 0.915, source: "open.er-api.com", date: "2026-12-05" }],
    });
  });
});
