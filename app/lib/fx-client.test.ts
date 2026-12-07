import { afterEach, describe, expect, it, vi } from "vitest";
import { boardFromLatest, loadFxBoard, savedBoard, savedFx } from "./fx-client";

const latest = {
  base: "USD",
  updatedAt: "2026-12-05T00:02:31.000Z",
  rates: { USD: 1, PEN: 3.44, MXN: 19.61, EUR: 0.915, ARS: 1645, "X-1": 3 },
  official: {
    pen: { buy: 3.438, sell: 3.442, date: "2026-12-04", source: "BCRP (Perú · TC Interbancario)" },
    brl: { buy: 5.689, sell: 5.693, date: "2026-12-04", source: "Banco Central do Brasil (PTAX)" },
    cop: { rate: 3523.12, date: "2026-12-05", source: "Superfinanciera / datos.gov.co (TRM)" },
    clp: { rate: 1026.1, date: "2026-12-04", source: "Banco Central de Chile / mindicador.cl" },
    ars: [
      { casa: "oficial", nombre: "Oficial", buy: 1595, sell: 1645, updatedAt: "2026-12-04T18:00:00.000Z" },
      { casa: "blue", nombre: "Blue", buy: 1640, sell: 1660, updatedAt: "2026-12-04T18:05:00.000Z" },
      { casa: "tarjeta", nombre: "Tarjeta", buy: 2138.5, sell: 2138.5, updatedAt: "2026-12-04T18:00:00.000Z" },
      { casa: "mayorista", nombre: "Mayorista", buy: 1580, sell: 1590, updatedAt: "2026-12-04T18:00:00.000Z" },
    ],
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fx board", () => {
  it("labels each rate with the feed it came from and that feed's date", () => {
    const board = boardFromLatest(latest);
    expect(board.live).toBe(true);
    expect(board.quotes.PEN).toEqual({ rate: (3.438 + 3.442) / 2, buy: 3.438, sell: 3.442, source: "bcrp", date: "2026-12-04" });
    expect(board.quotes.BRL).toMatchObject({ buy: 5.689, sell: 5.693, source: "ptax", date: "2026-12-04" });
    expect(board.quotes.COP).toEqual({ rate: 3523.12, source: "trm", date: "2026-12-05" });
    expect(board.quotes.CLP).toEqual({ rate: 1026.1, source: "observed", date: "2026-12-04" });
    expect(board.quotes.MXN).toEqual({ rate: 19.61, source: "market", date: "2026-12-05" });
    expect(board.quotes.ARS).toEqual({ rate: 1620, buy: 1595, sell: 1645, source: "dolarapi", date: "2026-12-04" });
    expect(board.ars.blue).toEqual({ rate: 1650, buy: 1640, sell: 1660, source: "dolarapi", date: "2026-12-04" });
    expect(board.ars.tarjeta).toEqual({ rate: 2138.5, source: "dolarapi", date: "2026-12-04" });
    expect(Object.keys(board.ars)).toEqual(["oficial", "blue", "tarjeta"]);
    expect(board.quotes.GTQ).toEqual({ rate: savedFx.rates.GTQ, source: "saved", date: savedFx.date });
    expect(board.quotes["X-1"]).toBeUndefined();
  });

  it("is not live when no feed answered", () => {
    expect(boardFromLatest({}).live).toBe(false);
    expect(boardFromLatest({ updatedAt: "2026-12-05T00:00:00.000Z", rates: { USD: 1 }, official: {} }).live).toBe(false);
    expect(savedBoard()).toMatchObject({ live: false, ars: {}, quotes: { PEN: { rate: 3.44, source: "saved", date: "2026-12-04" } } });
  });

  it("returns nothing when the worker can't be reached and caches the first live answer", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<!doctype html>", { status: 200 })));
    expect(await loadFxBoard()).toBeNull();

    const fetch = vi.fn(async () => Response.json(latest));
    vi.stubGlobal("fetch", fetch);
    expect((await loadFxBoard())?.quotes.PEN.source).toBe("bcrp");
    expect((await loadFxBoard())?.ars.blue?.rate).toBe(1650);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
