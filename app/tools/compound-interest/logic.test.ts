import { describe, expect, it } from "vitest";
import { calculateCompound, effectiveAnnual, evaluateFlows, type Flow, monthlyRate, readFlows } from "./logic";

const base = { initial: 10_000, monthlyContribution: 500, years: 15, inflationPct: 3, compoundsPerYear: 12 as const };

const plain = (...amounts: number[]): Flow[] => amounts.map((amount) => ({ amount, day: null }));

const day = (text: string) => Date.parse(`${text}T00:00:00Z`) / 86_400_000;

describe("compound interest, checked against the closed-form future value", () => {
  it("matches the default nominal rate compounded monthly", () => {
    const result = calculateCompound({ ...base, ratePct: 9.5, kind: "nominal" });
    expect(result.finalBalance).toBe(239_320.25);
    expect(result.totalContributed).toBe(100_000);
    expect(result.totalInterest).toBe(139_320.25);
    expect(result.realFinalBalance).toBe(153_610.56);
    expect(result.effectiveRate).toBeCloseTo(0.09924758408100764, 14);
    expect(result.rows).toHaveLength(15);
  });

  it("converts TEA, TEM and other compounding periods", () => {
    expect(calculateCompound({ ...base, ratePct: 9.5, kind: "effective" }).finalBalance).toBe(230_102.52);
    expect(calculateCompound({ ...base, ratePct: 0.8, kind: "monthly" }).finalBalance).toBe(241_752.24);
    expect(calculateCompound({ ...base, ratePct: 9.5, kind: "nominal", compoundsPerYear: 4 }).finalBalance).toBe(237_533.51);
    expect(calculateCompound({ ...base, ratePct: 9.5, kind: "nominal", compoundsPerYear: 1 }).finalBalance).toBe(230_102.52);
    expect(monthlyRate(9.5, "effective")).toBeCloseTo(0.007591534290582569, 15);
    expect(monthlyRate(9.5, "nominal", 4)).toBeCloseTo(0.007854807129671793, 15);
    expect(effectiveAnnual(0.008)).toBeCloseTo(0.10033869371614634, 14);
  });
});

describe("reading cash flows", () => {
  it("keeps decimal commas and thousands separators together", () => {
    expect(readFlows("-50000\n16000\n18000\n21000\n24000", "es-PE").flows).toEqual(plain(-50000, 16000, 18000, 21000, 24000));
    expect(readFlows("-50.000; 16.000,50; 18.000", "es-PE").flows).toEqual(plain(-50000, 16000.5, 18000));
    expect(readFlows("-10000, 3500, 4000", "en-US").flows).toEqual(plain(-10000, 3500, 4000));
    expect(readFlows("Flujo\n(1,500.00)\n$ 2,000.75", "en-US").flows).toEqual(plain(-1500, 2000.75));
  });

  it("refuses text it can't read instead of shifting the periods", () => {
    expect(readFlows("-50000\n16000\nabc\n18000", "es-PE")).toMatchObject({ flows: [], problem: "unread", unread: ["abc"] });
  });

  it("reads dates day-first or month-first from the data and the locale", () => {
    const peru = readFlows("Fecha;Monto\n01/01/2008;-10000\n01/03/2008;2750\n30/10/2008;4250\n15/02/2009;3250\n01/04/2009;2750", "es-PE");
    expect(peru.dated).toBe(true);
    expect(peru.flows.map((flow) => flow.day)).toEqual(["2008-01-01", "2008-03-01", "2008-10-30", "2009-02-15", "2009-04-01"].map(day));
    const us = readFlows("1/1/2008\t-10000\n3/1/2008\t2750\n10/30/2008\t4250", "en-US");
    expect(us.flows.map((flow) => flow.day)).toEqual(["2008-01-01", "2008-03-01", "2008-10-30"].map(day));
    expect(readFlows("01/03/2008; -10000\n01/04/2008; 2750", "es-AR").flows[1].day).toBe(day("2008-04-01"));
    expect(readFlows("01/03/2008; -10000\n01/04/2008; 2750", "en-US").flows[1].day).toBe(day("2008-01-04"));
    expect(readFlows("2009-04-01; 2750\n2008-01-01; -10000", "pt-BR").flows).toEqual([
      { amount: -10000, day: day("2008-01-01") },
      { amount: 2750, day: day("2009-04-01") },
    ]);
  });

  it("flags mixed, conflicting and impossible dates", () => {
    expect(readFlows("01/01/2008; -100\n200", "es-PE").problem).toBe("mixed");
    expect(readFlows("13/01/2008; -100\n01/13/2008; 200", "es-PE").problem).toBe("dates");
    expect(readFlows("31/02/2008; -100\n01/03/2008; 200", "es-PE")).toMatchObject({ problem: "unread", unread: ["31/02/2008"] });
  });
});

describe("NPV, IRR and payback, checked against numpy", () => {
  it("matches the default project", () => {
    const result = evaluateFlows(plain(-50000, 16000, 18000, 21000, 24000), 10);
    expect(result.npv).toBeCloseTo(11_591.421351000601, 8);
    expect(result.irrs).toHaveLength(1);
    expect(result.irrs[0]).toBeCloseTo(0.19567243041271354, 12);
    expect(result.payback).toEqual({ periods: expect.closeTo(2.761904761904762, 12), day: null });
    expect(result.discountedPayback).toEqual({ periods: expect.closeTo(3.292875, 9), day: null });
    expect(result.rows.map((row) => row.discountedCumulative)).toEqual(
      [-50000, -35454.54545455, -20578.51239669, -4800.90157776, 11591.421351].map((value) => expect.closeTo(value, 6)),
    );
  });

  it("matches another project", () => {
    const result = evaluateFlows(plain(-10000, 3500, 4000, 4500, 3000), 10);
    expect(result.npv).toBeCloseTo(1917.5602759374342, 8);
    expect(result.irrs[0]).toBeCloseTo(0.18644842020568064, 12);
  });

  it("finds every IRR when the flows change sign more than once", () => {
    expect(evaluateFlows(plain(-1600, 10000, -10000), 10).irrs.map((rate) => Number(rate.toFixed(10)))).toEqual([0.25, 4]);
    expect(evaluateFlows(plain(-100, 230, -132), 10).irrs.map((rate) => Number(rate.toFixed(10)))).toEqual([0.1, 0.2]);
  });

  it("gives no IRR or payback when there isn't one", () => {
    expect(evaluateFlows(plain(100, 200), 10).irrs).toEqual([]);
    expect(evaluateFlows(plain(-100, 10, 10), 10).payback).toBeNull();
    expect(evaluateFlows(plain(100, -20, 50), 10).payback).toEqual({ periods: 0, day: null });
    expect(evaluateFlows(plain(-100, 150, -80, 100), 0).payback).toEqual({ periods: expect.closeTo(2.3, 12), day: null });
  });

  it("matches Excel's XNPV and XIRR example", () => {
    const { flows } = readFlows("01/01/2008;-10000\n01/03/2008;2750\n30/10/2008;4250\n15/02/2009;3250\n01/04/2009;2750", "es-PE");
    const result = evaluateFlows(flows, 9);
    expect(result.npv).toBeCloseTo(2086.6476020315354, 8);
    expect(result.irrs).toHaveLength(1);
    expect(result.irrs[0]).toBeCloseTo(0.3733625335188314, 12);
    expect(result.payback?.day).toBe(day("2009-02-15"));
    expect(result.discountedPayback?.day).toBe(day("2009-04-01"));
  });
});
