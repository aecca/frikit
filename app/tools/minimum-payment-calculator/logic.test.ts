import { describe, expect, it } from "vitest";
import { type Card, countryFromLanguages, minimumFor, monthlyRate, payOff } from "./logic";

const mexico: Card = { country: "MX", balance: 20000, rate: 0.45, limit: 50000, factor: 24, share: 0, floor: 0 };
const peru: Card = { country: "PE", balance: 5000, rate: 0.75, limit: 0, factor: 24, share: 0, floor: 0 };
const britain: Card = { country: "GB", balance: 3000, rate: 0.25, limit: 0, factor: 24, share: 0.01, floor: 5 };
const unitedStates: Card = { country: "US", balance: 5000, rate: 0.22, limit: 0, factor: 24, share: 0.01, floor: 25 };

describe("minimumFor in Mexico", () => {
  it("adds 1.5% of the debt to the interest and its VAT", () => {
    expect(minimumFor(mexico, 20000)).toEqual({ interest: 750, vat: 120, capital: 300, amount: 1170, owed: 20870, rule: "balance" });
  });

  it("never asks less than 1.25% of the credit limit", () => {
    expect(minimumFor(mexico, 5000)).toMatchObject({ interest: 187.5, vat: 30, amount: 625, rule: "limit" });
  });

  it("asks the whole debt when the minimum would be larger", () => {
    expect(minimumFor(mexico, 500)).toMatchObject({ amount: 521.75, owed: 521.75, rule: "all" });
  });
});

describe("minimumFor in Peru", () => {
  it("adds the debt divided by the revolving factor to the interest", () => {
    expect(minimumFor(peru, 5000)).toEqual({ interest: 238.7, vat: 0, capital: 208.33, amount: 447.03, owed: 5238.7, rule: "factor" });
  });

  it("asks at least S/ 30 of capital", () => {
    expect(minimumFor(peru, 600)).toMatchObject({ interest: 28.64, capital: 30, amount: 58.64, rule: "floor" });
  });

  it("asks the whole debt when it is below the floor", () => {
    expect(minimumFor(peru, 25)).toMatchObject({ amount: 26.19, rule: "all" });
  });
});

describe("minimumFor in the United Kingdom", () => {
  it("compounds the APR into a monthly rate", () => {
    expect(monthlyRate(britain)).toBeCloseTo(0.018769, 6);
  });

  it("adds 1% of the debt to the interest", () => {
    expect(minimumFor(britain, 3000)).toEqual({ interest: 56.31, vat: 0, capital: 30, amount: 86.31, owed: 3056.31, rule: "percent" });
  });

  it("never asks less than the card's lowest payment", () => {
    expect(minimumFor(britain, 150)).toMatchObject({ interest: 2.82, capital: 2.18, amount: 5, rule: "lowest" });
  });

  it("asks the whole debt when it is below the lowest payment", () => {
    expect(minimumFor(britain, 4)).toMatchObject({ amount: 4.08, owed: 4.08, rule: "all" });
  });
});

describe("minimumFor in the United States", () => {
  it("divides the APR by 12", () => {
    expect(monthlyRate(unitedStates)).toBe(0.22 / 12);
  });

  it("adds 1% of the debt to the interest", () => {
    expect(minimumFor(unitedStates, 5000)).toEqual({ interest: 91.67, vat: 0, capital: 50, amount: 141.67, owed: 5091.67, rule: "percent" });
  });

  it("never asks less than $25", () => {
    expect(minimumFor(unitedStates, 800)).toMatchObject({ interest: 14.67, capital: 10.33, amount: 25, rule: "lowest" });
  });
});

describe("countryFromLanguages", () => {
  it("takes the first language with a country the calculator knows", () => {
    expect(countryFromLanguages(["en-GB", "en"], "en")).toBe("GB");
    expect(countryFromLanguages(["es-US"], "es")).toBe("US");
    expect(countryFromLanguages(["und-PE", "en-US"], "en")).toBe("PE");
  });

  it("falls back on the page language", () => {
    expect(countryFromLanguages(["es-419", "de-DE"], "es")).toBe("MX");
    expect(countryFromLanguages([], "pt")).toBe("MX");
    expect(countryFromLanguages([], "en")).toBe("US");
  });
});

describe("payOff", () => {
  it("takes years when paying only the Mexican minimum", () => {
    expect(payOff(mexico, { times: 1 })).toEqual({ months: 74, interest: 36309.9, paid: 56309.9, first: 1170, ended: true });
  });

  it("shortens the Mexican debt with twice and five times the minimum", () => {
    expect(payOff(mexico, { times: 2 })).toMatchObject({ months: 20, interest: 8475.8, first: 2340 });
    expect(payOff(mexico, { times: 5 })).toMatchObject({ months: 6, interest: 2754.62, first: 5850 });
  });

  it("pays a fixed amount every month", () => {
    expect(payOff(mexico, { fixed: 2000 })).toMatchObject({ months: 14, interest: 6826.83, paid: 26826.83, first: 2000 });
  });

  it("follows the Peruvian minimum to the end", () => {
    expect(payOff(peru, { times: 1 })).toEqual({ months: 70, interest: 5333.46, paid: 10333.46, first: 447.03, ended: true });
    expect(payOff(peru, { times: 2 })).toMatchObject({ months: 24, interest: 1723.15 });
    expect(payOff(peru, { fixed: 600 })).toMatchObject({ months: 11, interest: 1527.26 });
  });

  it("takes about 25 years to clear £2,000 at 26% paying the UK minimum", () => {
    expect(payOff({ ...britain, balance: 2000, rate: 0.26 }, { times: 1 })).toMatchObject({ months: 302, interest: 3669.76, first: 58.89, ended: true });
  });

  it("follows the UK and US minimums to the end", () => {
    expect(payOff(britain, { times: 1 })).toEqual({ months: 341, interest: 5414.86, paid: 8414.86, first: 86.31, ended: true });
    expect(payOff(britain, { times: 2 })).toMatchObject({ months: 94, interest: 1406.73 });
    expect(payOff(unitedStates, { times: 1 })).toEqual({ months: 230, interest: 8099.7, paid: 13099.7, first: 141.67, ended: true });
    expect(payOff(unitedStates, { fixed: 300 })).toMatchObject({ months: 21, interest: 1021.61 });
  });

  it("ends sooner with a higher lowest payment", () => {
    expect(payOff({ ...unitedStates, floor: 40 }, { times: 1 })).toMatchObject({ months: 184, interest: 7459.63 });
  });

  it("pays the debt plus the interest in total", () => {
    for (const card of [mexico, peru, britain, unitedStates]) {
      const result = payOff(card, { times: 1 });
      expect(result.paid).toBeCloseTo(card.balance + result.interest, 2);
    }
  });

  it("keeps going with a low credit limit", () => {
    expect(payOff({ ...mexico, limit: 1000 }, { times: 1 })).toMatchObject({ months: 333, ended: true });
  });
});
