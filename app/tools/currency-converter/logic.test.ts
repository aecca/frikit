import { describe, expect, it } from "vitest";
import { readXlsx } from "~/lib/xlsx";
import {
  buildFallbackHistory,
  computeSeriesStats,
  convertAmount,
  fallbackLatest,
  historyToCsv,
  historyToXlsx,
} from "./logic";

describe("currency-converter logic", () => {
  it("converts between USD and any LATAM/world currency accurately", () => {
    const rates = { USD: 1, PEN: 3.5, MXN: 20, EUR: 0.9 };
    expect(convertAmount(100, "USD", "PEN", rates)).toBeCloseTo(350, 4);
    expect(convertAmount(350, "PEN", "USD", rates)).toBeCloseTo(100, 4);
    expect(convertAmount(350, "PEN", "MXN", rates)).toBeCloseTo(2000, 4);
    expect(convertAmount(100, "USD", "ZZZ", rates)).toBe(0);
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
    expect(stats!.changeAbs).toBeCloseTo(0.17, 4);
    expect(stats!.changePct).toBeCloseTo(5, 3);
    expect(stats!.minDate).toBe("2026-11-01");
    expect(stats!.maxDate).toBe("2026-11-03");
  });

  it("exports historical FX data to CSV and XLSX and provides offline fallback", () => {
    expect(fallbackLatest.rates.PEN).toBeGreaterThan(0);
    const hist = buildFallbackHistory("PEN", 30);
    expect(hist.points).toHaveLength(30);
    const csv = historyToCsv(hist, { date: "Fecha", rate: "Promedio", buy: "Compra", sell: "Venta" });
    expect(csv).toContain("Fecha,Promedio");
    const xlsx = historyToXlsx(hist, { date: "Fecha", rate: "Promedio", buy: "Compra", sell: "Venta" });
    const sheets = readXlsx(xlsx);
    expect(sheets[0].rows.length).toBe(31);
  });
});
