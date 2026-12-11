import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";
import { type Card, minimumFor, payOff } from "./logic";

const [minimum] = agentTools("es");

function run(input: Record<string, unknown>) {
  return minimum.run(input, new AbortController().signal);
}

const mexico = { country: "MX", balance: 20000, annualRate: 45, creditLimit: 50000 };

describe("calculate_credit_card_minimum_payment", () => {
  it("is one read-only tool that needs the country, the debt and the rate", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["calculate_credit_card_minimum_payment"]);
    expect(minimum.readOnly).toBe(true);
    expect(minimum.input).toMatchObject({ type: "object", required: ["country", "balance", "annualRate"], properties: { country: { enum: ["MX", "PE", "GB", "US"] } } });
  });

  it("works out a Mexican minimum and how long each plan takes", () => {
    expect(run({ ...mexico, fixedPayment: 2000 })).toEqual({
      country: "MX",
      minimumPayment: { interest: 750, vat: 120, principal: 300, amount: 1170, rule: "balance" },
      plans: [
        { plan: "minimum", firstPayment: 1170, months: 74, interest: 36309.9, totalPaid: 56309.9, paidOff: true },
        { plan: "double", firstPayment: 2340, months: 20, interest: 8475.8, totalPaid: 28475.8, paidOff: true },
        { plan: "five", firstPayment: 5850, months: 6, interest: 2754.62, totalPaid: 22754.62, paidOff: true },
        { plan: "fixed", firstPayment: 2000, months: 14, interest: 6826.83, totalPaid: 26826.83, paidOff: true },
      ],
    });
  });

  it("uses the revolving factor and the S/ 30 floor in Peru", () => {
    expect(run({ country: "PE", balance: 5000, annualRate: 75 })).toMatchObject({
      minimumPayment: { interest: 238.7, vat: 0, principal: 208.33, amount: 447.03, rule: "factor" },
      plans: [{ plan: "minimum", months: 70, interest: 5333.46 }, { plan: "double", months: 24, interest: 1723.15 }, { plan: "five" }],
    });
    expect(run({ country: "PE", balance: 600, annualRate: 75 })).toMatchObject({ minimumPayment: { principal: 30, rule: "floor" } });
  });

  it("adds 1% of the debt to the interest in the United Kingdom and the United States", () => {
    expect(run({ country: "GB", balance: 3000, annualRate: 25 })).toMatchObject({
      country: "GB",
      minimumPayment: { interest: 56.31, vat: 0, principal: 30, amount: 86.31, rule: "percent" },
      plans: [{ plan: "minimum", months: 341, interest: 5414.86 }, { plan: "double", months: 94 }, { plan: "five" }],
    });
    expect(run({ country: "GB", balance: 150, annualRate: 25 })).toMatchObject({ minimumPayment: { amount: 5, rule: "lowest" } });
    expect(run({ country: "US", balance: 5000, annualRate: 22 })).toMatchObject({
      minimumPayment: { interest: 91.67, principal: 50, amount: 141.67, rule: "percent" },
      plans: [{ plan: "minimum", months: 230, interest: 8099.7 }, {}, {}],
    });
  });

  it("follows the card's own terms when they differ", () => {
    expect(run({ country: "US", balance: 5000, annualRate: 22, percentOfBalance: 2 })).toMatchObject({ minimumPayment: { principal: 100, amount: 191.67 } });
    expect(run({ country: "US", balance: 5000, annualRate: 22, lowestPayment: 40 })).toMatchObject({ plans: [{ plan: "minimum", months: 184 }, {}, {}] });
  });

  it("gives what the page shows for the same details", () => {
    const card: Card = { country: "MX", balance: 12345.67, rate: 0.6299, limit: 80000, factor: 24, share: 0, floor: 0 };
    const page = minimumFor(card, card.balance);
    const fixed = payOff(card, { fixed: 1500 });
    expect(run({ country: "MX", balance: 12345.67, annualRate: 62.99, creditLimit: 80000, fixedPayment: 1500 })).toMatchObject({
      minimumPayment: { interest: page.interest, vat: page.vat, principal: page.capital, amount: page.amount, rule: page.rule },
      plans: [{}, {}, {}, { plan: "fixed", months: fixed.months, interest: fixed.interest, totalPaid: fixed.paid }],
    });
  });

  it("says when a debt is never paid off", () => {
    const { plans } = run({ ...mexico, creditLimit: 1 }) as { plans: { plan: string; months: number; paidOff: boolean }[] };
    expect(plans.map(({ plan, paidOff }) => ({ plan, paidOff }))).toEqual([
      { plan: "minimum", paidOff: false },
      { plan: "double", paidOff: true },
      { plan: "five", paidOff: true },
    ]);
    expect(plans[0].months).toBe(1200);
  });

  it("explains what to fix when the input is wrong", () => {
    expect(run({ balance: 20000, annualRate: 45 })).toEqual({ error: "Set country to one of MX, PE, GB, US." });
    expect(run({ ...mexico, balance: 0 })).toEqual({ error: "Send balance as a number over 0, like 20000." });
    expect(run({ country: "MX", balance: 20000, annualRate: 45 })).toEqual({
      error: "Send creditLimit as a number from 0 to under 1,000,000,000, like 50000.",
    });
    expect(run({ ...mexico, creditLimit: 0 })).toEqual({ error: "Send creditLimit as a number over 0, like 50000: Mexican cards need it." });
    expect(run({ country: "PE", balance: 5000, annualRate: 75, factor: 0.5 })).toEqual({ error: "Send factor as a number from 1 up, like 24, or leave it out." });
    expect(run({ country: "GB", balance: 3000, annualRate: 25, lowestPayment: -5 })).toEqual({
      error: "Send lowestPayment as a number from 0 to under 1,000,000,000, like 5, or leave it out.",
    });
    expect(run({ ...mexico, fixedPayment: 1000 })).toEqual({ error: "Send fixedPayment of at least the first minimum payment, 1170, or leave it out." });
  });
});
