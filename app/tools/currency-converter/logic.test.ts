import { describe, expect, it } from "vitest";
import { type FxBoard, savedBoard } from "~/lib/fx-client";
import { readXlsx } from "~/lib/xlsx";
import {
  computeSeriesStats,
  convert,
  formatRate,
  historyKeyFor,
  historyToCsv,
  historyToXlsx,
  minorUnits,
  readHistory,
  references,
} from "./logic";

const board: FxBoard = {
  live: true,
  quotes: {
    PEN: { rate: (3.438 + 3.442) / 2, buy: 3.438, sell: 3.442, source: "bcrp", date: "2026-12-04" },
    BRL: { rate: (5.689 + 5.693) / 2, buy: 5.689, sell: 5.693, source: "ptax", date: "2026-12-04" },
    COP: { rate: 3523.12, source: "trm", date: "2026-12-05" },
    EUR: { rate: 0.915, source: "market", date: "2026-12-05" },
    GBP: { rate: 0.766, source: "saved", date: "2026-12-04" },
    ARS: { rate: 1620, buy: 1595, sell: 1645, source: "dolarapi", date: "2026-12-04" },
  },
  ars: {
    oficial: { rate: 1620, buy: 1595, sell: 1645, source: "dolarapi", date: "2026-12-04" },
    blue: { rate: 1650, buy: 1640, sell: 1660, source: "dolarapi", date: "2026-12-04" },
  },
};

const headers = { date: "Fecha", buy: "Compra", sell: "Venta", mid: "Promedio", rate: "Tipo de cambio" };

describe("currency-converter logic", () => {
  it("converts through the dollar at the mid, buy or sell price", () => {
    const mid = convert(board, 100, "USD", "PEN", "mid", "oficial");
    expect(mid.result).toBeCloseTo(344, 10);
    expect(convert(board, 100, "USD", "PEN", "buy", "oficial").result).toBeCloseTo(343.8, 10);
    expect(convert(board, 100, "USD", "PEN", "sell", "oficial").result).toBeCloseTo(344.2, 10);

    const cross = convert(board, 350, "PEN", "BRL", "mid", "oficial");
    if (cross.result === null) throw new Error("missing rate");
    expect(cross.result).toBeCloseTo(579.0261627906976, 10);
    expect(cross.unit).toBeCloseTo(1.6543604651162789, 12);
    expect(cross.inverse).toBeCloseTo(0.6044631874890178, 12);
    expect(cross.legs.map((leg) => leg.quote.source)).toEqual(["bcrp", "ptax"]);

    expect(convert(board, 100, "EUR", "PEN", "mid", "oficial").result).toBeCloseTo(375.9562841530055, 10);
    expect(convert(board, 5, "USD", "USD", "mid", "oficial")).toMatchObject({ result: 5, unit: 1, legs: [] });
  });

  it("converts pesos at the Argentine dollar that was picked", () => {
    expect(convert(board, 100, "USD", "ARS", "mid", "blue").result).toBeCloseTo(165000, 8);
    expect(convert(board, 100, "USD", "ARS", "sell", "blue").result).toBeCloseTo(166000, 8);
    expect(convert(board, 1000, "ARS", "USD", "sell", "blue").result).toBeCloseTo(0.6024096385542169, 12);
    expect(convert(board, 100, "USD", "ARS", "mid", "oficial").result).toBeCloseTo(162000, 8);
    expect(convert(board, 100, "USD", "ARS", "mid", "tarjeta")).toEqual({ legs: [], missing: ["ARS"], result: null });
    expect(convert(board, 100, "USD", "XYZ", "mid", "oficial")).toMatchObject({ missing: ["XYZ"], result: null });
  });

  it("uses the saved oficial rate for pesos when there are no Argentine quotes", () => {
    const saved = savedBoard();
    expect(convert(saved, 100, "USD", "ARS", "mid", "oficial").result).toBeCloseTo(164500, 8);
    expect(convert(saved, 100, "USD", "ARS", "mid", "blue").result).toBeNull();
  });

  it("offers shortcuts only for live official and Argentine quotes", () => {
    expect(references(board).map((item) => [item.code, item.name ?? item.kind])).toEqual([
      ["PEN", "BCRP"],
      ["BRL", "BCB PTAX"],
      ["COP", "TRM"],
      ["ARS", "oficial"],
      ["ARS", "blue"],
    ]);
    expect(references(savedBoard())).toEqual([]);
  });

  it("maps a currency and Argentine dollar to its history", () => {
    expect(historyKeyFor("PEN", "oficial")).toBe("PEN");
    expect(historyKeyFor("ARS", "blue")).toBe("ARS_BLUE");
    expect(historyKeyFor("ARS", "bolsa")).toBe("ARS_MEP");
    expect(historyKeyFor("ARS", "tarjeta")).toBeNull();
    expect(historyKeyFor("USD", "oficial")).toBeNull();
    expect(historyKeyFor("UYU", "oficial")).toBeNull();
  });

  it("reads history from the worker and names its real source", () => {
    const pen = readHistory("PEN", {
      source: "BCRP (Perú · TC Interbancario)",
      points: [
        { date: "2026-12-04", buy: 3.438, sell: 3.442, rate: 3.44 },
        { date: "2026-12-03", buy: 3.43, sell: 3.436, rate: 3.433 },
        { date: "03/12/2026", rate: 3.4 },
      ],
    });
    expect(pen?.source).toBe("bcrp");
    expect(pen?.points.map((point) => point.date)).toEqual(["2026-12-03", "2026-12-04"]);
    expect(pen?.points[1].rate).toBeCloseTo(3.44, 10);

    expect(readHistory("BRL", { source: "BCE / Frankfurter", points: [{ date: "2026-12-04", rate: 5.7 }] })?.source).toBe("ecb");
    expect(readHistory("BRL", { source: "Banco Central do Brasil (PTAX)", points: [{ date: "2026-12-04", sell: 5.69, rate: 5.69 }] })).toEqual({
      source: "ptax",
      points: [{ date: "2026-12-04", sell: 5.69, rate: 5.69 }],
    });
    expect(readHistory("ARS_BLUE", { points: [{ date: "2026-12-04", buy: 1640, sell: 1660, rate: 1660 }] })).toEqual({
      source: "argentinadatos",
      points: [{ date: "2026-12-04", buy: 1640, sell: 1660, rate: 1650 }],
    });
    expect(readHistory("MXN", { points: [] })).toBeNull();
    expect(readHistory("MXN", { error: "Upstream central bank feed temporarily unavailable" })).toBeNull();
    expect(readHistory("MXN", "<!doctype html>")).toBeNull();
  });

  it("computes min, max, average, and percentage change for a historical series", () => {
    const stats = computeSeriesStats([
      { date: "2026-11-01", rate: 3.4, buy: 3.39, sell: 3.41 },
      { date: "2026-11-02", rate: 3.5, buy: 3.49, sell: 3.51 },
      { date: "2026-11-03", rate: 3.57, buy: 3.56, sell: 3.58 },
    ]);
    expect(stats).not.toBeNull();
    expect(stats!.min).toBe(3.4);
    expect(stats!.max).toBe(3.57);
    expect(stats!.avg).toBeCloseTo(3.49, 10);
    expect(stats!.changeAbs).toBeCloseTo(0.17, 4);
    expect(stats!.changePct).toBeCloseTo(5, 3);
    expect(stats!.minDate).toBe("2026-11-01");
    expect(stats!.maxDate).toBe("2026-11-03");
    expect(computeSeriesStats([])).toBeNull();
  });

  it("exports history to CSV and Excel with buy, sell and mid when there are both prices", () => {
    const twoSided = [
      { date: "2026-12-03", buy: 3.43, sell: 3.436, rate: 3.433 },
      { date: "2026-12-04", sell: 3.442, rate: 3.442 },
    ];
    expect(historyToCsv(twoSided, headers)).toBe("Fecha,Compra,Venta,Promedio\r\n2026-12-03,3.43,3.436,3.433\r\n2026-12-04,,3.442,");
    expect(historyToCsv([{ date: "2026-12-05", rate: 3523.12 }], headers)).toBe("Fecha,Tipo de cambio\r\n2026-12-05,3523.12");
    const [sheet] = readXlsx(historyToXlsx("PEN", twoSided, headers));
    expect(sheet.name).toBe("USD-PEN");
    expect(sheet.rows).toEqual([
      ["Fecha", "Compra", "Venta", "Promedio"],
      ["2026-12-03", "3.43", "3.436", "3.433"],
      ["2026-12-04", "", "3.442", ""],
    ]);
  });

  it("formats rates and amounts with sensible digits", () => {
    expect(formatRate(3523.12, "es-PE")).toBe("3,523.12");
    expect(formatRate(3.44, "es-PE")).toBe("3.44");
    expect(formatRate(1 / 3523.12, "es-PE")).toBe("0.0002838");
    expect(formatRate(0.6044631874890178, "es-AR")).toBe("0,6045");
    expect(minorUnits("PEN")).toBe(2);
    expect(minorUnits("CLP")).toBe(0);
    expect(minorUnits("JPY")).toBe(0);
    expect(minorUnits("PYG")).toBe(0);
  });
});
