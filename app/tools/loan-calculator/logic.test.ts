import { describe, expect, it } from "vitest";
import es from "~/i18n/es";
import pt from "~/i18n/pt";
import {
  bankPresets,
  bankScheduleXlsx,
  calculateBankLoan,
  calculateLoan,
  effectiveAnnual,
  installment,
  type LoanInput,
  monthlyRate,
  problemOf,
  rateKindFromLanguages,
  scheduleCsv,
} from "./logic";

const loan = (input: Partial<LoanInput>): LoanInput => ({
  amount: 10_000,
  rate: 12,
  kind: "nominal",
  months: 12,
  fees: 0,
  ...input,
});

describe("rate conversions", () => {
  it("turns an effective annual rate (TEA) into its compound monthly rate", () => {
    expect(monthlyRate(12, "effective")).toBeCloseTo(0.009488792934583, 14);
    expect(monthlyRate(20, "effective")).toBeCloseTo(0.015309470499731, 14);
    expect(monthlyRate(30, "effective")).toBeCloseTo(0.022104450593615, 14);
    expect(monthlyRate(0, "effective")).toBe(0);
  });

  it("divides a nominal annual rate (TNA) by twelve", () => {
    expect(monthlyRate(12, "nominal")).toBeCloseTo(0.01, 15);
    expect(monthlyRate(36, "nominal")).toBeCloseTo(0.03, 15);
  });

  it("takes a monthly rate as it is", () => {
    expect(monthlyRate(2, "monthly")).toBe(0.02);
  });

  it("compounds a monthly rate back into an effective annual rate", () => {
    expect(effectiveAnnual(0.01)).toBeCloseTo(0.126825030131970, 14);
    expect(effectiveAnnual(0.02)).toBeCloseTo(0.268241794562545, 14);
    expect(effectiveAnnual(0.03)).toBeCloseTo(0.425760886846178, 14);
    expect(effectiveAnnual(monthlyRate(45, "effective"))).toBeCloseTo(0.45, 14);
  });
});

describe("installments", () => {
  it("matches textbook French-system payments", () => {
    expect(installment(10_000, 0.01, 12)).toBeCloseTo(888.487886783, 8);
    expect(installment(100_000, 0.005, 360)).toBeCloseTo(599.550525, 5);
    expect(installment(1200, 0, 12)).toBe(100);
  });
});

describe("amortization schedule", () => {
  it("rounds each month to cents and closes the balance at zero", () => {
    const result = calculateLoan(loan({}));
    expect(result.payment).toBe(88_849);
    expect(result.rows[0]).toEqual({ month: 1, payment: 88_849, interest: 10_000, principal: 78_849, fees: 0, balance: 921_151 });
    expect(result.rows[1]).toEqual({ month: 2, payment: 88_849, interest: 9212, principal: 79_637, fees: 0, balance: 841_514 });
    expect(result.rows).toHaveLength(12);
    expect(result.rows.at(-1)?.balance).toBe(0);
    expect(result.rows.reduce((sum, row) => sum + row.principal, 0)).toBe(1_000_000);
    expect(Math.abs(result.interest - 66_185)).toBeLessThanOrEqual(2);
    expect(result.total).toBe(1_000_000 + result.interest);
    expect(result.lastPayment).toBe(result.rows.at(-1)?.payment);
    expect(Math.abs(result.lastPayment - result.payment)).toBeLessThanOrEqual(12);
  });

  it("pays a 30-year mortgage at 6 % APR in 599.55 a month", () => {
    const result = calculateLoan(loan({ amount: 100_000, rate: 6, months: 360 }));
    expect(result.payment).toBe(59_955);
    expect(result.rows.at(-1)?.balance).toBe(0);
    expect(result.monthlyRate).toBeCloseTo(0.005, 15);
    expect(result.effectiveRate).toBeCloseTo(0.0616778118645, 12);
  });

  it("works from a TEA, as quoted in Peru, Colombia and Chile", () => {
    const result = calculateLoan(loan({ amount: 5000, rate: 30, kind: "effective", months: 24 }));
    expect(result.payment).toBe(Math.round(installment(500_000, 0.022104450593615, 24)));
    expect(result.effectiveRate).toBeCloseTo(0.3, 12);
  });

  it("splits a loan with no interest into equal parts", () => {
    const result = calculateLoan(loan({ amount: 1000, rate: 0, months: 3 }));
    expect(result.rows.map((row) => row.payment)).toEqual([33_333, 33_333, 33_334]);
    expect(result.interest).toBe(0);
  });

  it("adds monthly insurance and fees to each payment and to the total", () => {
    const result = calculateLoan(loan({ fees: 10 }));
    expect(result.payment).toBe(89_849);
    expect(result.rows[0]).toMatchObject({ payment: 89_849, fees: 1000 });
    expect(result.fees).toBe(12_000);
    expect(result.total).toBe(1_000_000 + result.interest + 12_000);
  });
});

describe("checking the input", () => {
  it("names the field to fix", () => {
    expect(problemOf(loan({}))).toBeNull();
    expect(problemOf(loan({ amount: 0 }))).toBe("amount");
    expect(problemOf(loan({ amount: Number.NaN }))).toBe("amount");
    expect(problemOf(loan({ rate: -1 }))).toBe("rate");
    expect(problemOf(loan({ rate: 101, kind: "monthly" }))).toBe("rate");
    expect(problemOf(loan({ rate: 1001 }))).toBe("rate");
    expect(problemOf(loan({ months: 0 }))).toBe("months");
    expect(problemOf(loan({ months: 12.5 }))).toBe("months");
    expect(problemOf(loan({ months: 601 }))).toBe("months");
    expect(problemOf(loan({ fees: -5 }))).toBe("fees");
  });
});

describe("CSV", () => {
  const headers = { es: es.tools["loan-calculator"].csvHeaders, pt: pt.tools["loan-calculator"].csvHeaders };

  it("starts with a BOM and uses commas where the decimal mark is a period", () => {
    const csv = scheduleCsv(calculateLoan(loan({ amount: 1000, rate: 0, months: 2 })), headers.es, ".");
    expect(csv).toBe("﻿Mes,Cuota,Interés,Capital,Saldo\r\n1,500.00,0.00,500.00,500.00\r\n2,500.00,0.00,500.00,0.00\r\nTotal,1000.00,0.00,1000.00,\r\n");
  });

  it("uses semicolons where the decimal mark is a comma, and adds fees when there are any", () => {
    const csv = scheduleCsv(calculateLoan(loan({ amount: 1000, rate: 0, months: 1, fees: 5 })), headers.pt, ",");
    expect(csv).toBe(
      "﻿Mês;Parcela;Juros;Amortização;Seguros e tarifas;Saldo devedor\r\n1;1005,00;0,00;1000,00;5,00;0,00\r\nTotal;1005,00;0,00;1000,00;5,00;\r\n",
    );
  });
});

describe("default rate type", () => {
  it("follows how rates are quoted in the browser's region", () => {
    expect(rateKindFromLanguages(["es-PE"], "es")).toBe("effective");
    expect(rateKindFromLanguages(["es-CO"], "es")).toBe("effective");
    expect(rateKindFromLanguages(["es-AR"], "es")).toBe("nominal");
    expect(rateKindFromLanguages(["es-MX"], "es")).toBe("nominal");
    expect(rateKindFromLanguages(["es-CL"], "es")).toBe("monthly");
    expect(rateKindFromLanguages(["pt-BR"], "pt")).toBe("monthly");
    expect(rateKindFromLanguages(["es-419", "es"], "es")).toBe("effective");
    expect(rateKindFromLanguages(["en"], "en")).toBe("nominal");
  });
});

describe("bank-grade loan simulator (BCP, BBVA, SAC, TCEA/CAT/CET, grace, prepayments)", () => {
  it("computes Peru BCP/BBVA double payments in July & December, desgravamen, and real TCEA > TEA", () => {
    const res = calculateBankLoan({
      amount: 100_000,
      downPaymentPct: 20,
      rate: 10,
      kind: "effective",
      months: 24,
      desgravamenPct: 0.05,
      fixedMonthlyFee: 20,
      doublePayments: true,
      startMonth: 1,
    });
    expect(res.financedPrincipal).toBe(8_000_000);
    expect(res.rows.at(-1)?.balance).toBe(0);
    expect(res.doublePayment).not.toBeNull();
    expect(res.doublePayment!).toBeGreaterThan(res.regularPayment * 1.8);
    expect(res.tceaRate).toBeGreaterThan(res.effectiveRate);
    expect(bankPresets.length).toBeGreaterThanOrEqual(7);
  });

  it("supports Mexican IVA on interest + opening commission (CAT) and Brazilian SAC decreasing payments", () => {
    const mx = calculateBankLoan({
      amount: 100_000,
      rate: 18,
      kind: "nominal",
      months: 24,
      openingFeePct: 2,
      interestVatPct: 16,
    });
    expect(mx.openingFee).toBe(200_000);
    expect(mx.totalVat).toBeGreaterThan(0);
    expect(mx.tceaRate).toBeGreaterThan(mx.effectiveRate);

    const sac = calculateBankLoan({
      amount: 120_000,
      rate: 1,
      kind: "monthly",
      months: 12,
      system: "sac",
    });
    expect(sac.rows[0].payment).toBeGreaterThan(sac.rows[11].payment);
    expect(sac.rows.at(-1)?.balance).toBe(0);
  });

  it("handles total grace period capitalization, prepayment savings, and XLSX export", () => {
    const withGrace = calculateBankLoan({
      amount: 50_000,
      rate: 12,
      kind: "effective",
      months: 24,
      graceMonths: 2,
      graceMode: "total",
    });
    expect(withGrace.rows[0].payment).toBe(0);
    expect(withGrace.rows[0].balance).toBeGreaterThan(5_000_000);
    expect(withGrace.rows.at(-1)?.balance).toBe(0);

    const prepaid = calculateBankLoan({
      amount: 50_000,
      rate: 15,
      kind: "effective",
      months: 36,
      prepayAmount: 10_000,
      prepayMonth: 6,
      prepayMode: "reduceTerm",
    });
    expect(prepaid.interestSaved).toBeGreaterThan(0);
    expect(prepaid.monthsSaved).toBeGreaterThan(0);
    expect(prepaid.actualMonths).toBeLessThan(36);

    const xlsx = bankScheduleXlsx(prepaid, { ...es.tools["loan-calculator"].csvHeaders, vat: "IVA", prepay: "Prepago" });
    expect(xlsx.byteLength).toBeGreaterThan(500);
  });
});
