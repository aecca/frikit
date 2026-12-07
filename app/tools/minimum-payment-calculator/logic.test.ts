import { describe, expect, it } from "vitest";
import { type Card, minimumFor, payOff } from "./logic";

const mexico: Card = { country: "MX", balance: 20000, rate: 0.45, limit: 50000, factor: 24 };
const peru: Card = { country: "PE", balance: 5000, rate: 0.75, limit: 0, factor: 24 };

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

  it("pays the debt plus the interest in total", () => {
    for (const card of [mexico, peru]) {
      const result = payOff(card, { times: 1 });
      expect(result.paid).toBeCloseTo(card.balance + result.interest, 2);
    }
  });

  it("keeps going with a low credit limit", () => {
    expect(payOff({ ...mexico, limit: 1000 }, { times: 1 })).toMatchObject({ months: 333, ended: true });
  });
});
