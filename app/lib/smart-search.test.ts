import { describe, expect, it } from "vitest";
import es from "~/i18n/es";
import { tools } from "./registry";
import { damerauDistance, evaluateInstantAnswer, smartRankTools } from "./smart-search";

describe("smart-search instant answers and fuzzy cross-language ranking", () => {
  it("computes bounded Damerau-Levenshtein distances including adjacent transpositions", () => {
    expect(damerauDistance("josn", "json", 1)).toBe(1);
    expect(damerauDistance("comprimr", "comprimir", 1)).toBe(1);
    expect(damerauDistance("hipotca", "hipoteca", 1)).toBe(1);
    expect(damerauDistance("abcdef", "zzzzzz", 2)).toBeGreaterThan(2);
  });

  it("evaluates instant arithmetic, percentages, unit conversions, HEX colors, and UUIDs", () => {
    const math = evaluateInstantAnswer("(1250 + 350) / 4", "es-PE");
    expect(math?.kind).toBe("math");
    expect(math?.copyValue).toBe("400");

    const pct = evaluateInstantAnswer("18% de 500", "es-PE");
    expect(pct?.kind).toBe("percent");
    expect(pct?.copyValue).toBe("90");

    const unit = evaluateInstantAnswer("100 km a millas", "es-PE");
    expect(unit?.kind).toBe("unit");
    expect(Number(unit?.copyValue)).toBeCloseTo(62.137, 2);

    const temp = evaluateInstantAnswer("32 f a c", "es-PE");
    expect(temp?.copyValue).toBe("0");

    const hex = evaluateInstantAnswer("#ff5500", "es-PE");
    expect(hex?.kind).toBe("color");
    expect(hex?.value).toBe("rgb(255, 85, 0)");

    const uuid = evaluateInstantAnswer("uuid", "es-PE");
    expect(uuid?.kind).toBe("uuid");
    expect(uuid?.value).toMatch(/^[0-9a-f-]{36}$/);

    const board = {
      live: true,
      ars: {},
      quotes: {
        PEN: { rate: 3.5, buy: 3.49, sell: 3.51, source: "bcrp" as const, date: "2026-12-04" },
        EUR: { rate: 0.875, source: "saved" as const, date: "2026-12-04" },
      },
    };
    const fx = evaluateInstantAnswer("100 dolares a soles", "es-PE", board);
    expect(fx?.kind).toBe("fx");
    expect(fx?.copyValue).toBe("350.00");
    expect(fx?.detail).toBe("1 USD = 3.5 PEN · BCRP, 4 dic. 2026");
    expect(fx?.toolId).toBe("currency-converter");
    expect(evaluateInstantAnswer("100 dolares a soles", "es-PE")).toBeNull();
    expect(evaluateInstantAnswer("100 euros a soles", "es-PE", board)).toBeNull();

    // Plain year/text should not trigger instant math
    expect(evaluateInstantAnswer("2026", "es-PE")).toBeNull();
    expect(evaluateInstantAnswer("unir pdf", "es-PE")).toBeNull();
  });

  it("matches typos, bank names, file extensions, and cross-language queries", () => {
    const entries = tools.map((t) => ({ id: t.id, ...es.tools[t.id] }));
    expect(smartRankTools("formatear josn", entries)[0]).toBe("json-formatter");
    expect(smartRankTools("comprimr pdf", entries).slice(0, 3)).toContain("pdf-compress");
    expect(smartRankTools("prestamo bcp tcea", entries)[0]).toBe("loan-calculator");
    expect(smartRankTools("merge pdf", entries).slice(0, 2)).toContain("pdf-merge");
    expect(smartRankTools(".sqlite", entries)[0]).toBe("sql-playground");
  });
});
