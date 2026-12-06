import { describe, expect, it } from "vitest";
import es from "~/i18n/es";
import { agentTools } from "./agent";

const [calculate, list] = agentTools("es", es);
const signal = new AbortController().signal;

describe("VAT tools", () => {
  it("offers calculate_vat and list_vat_rates, both read-only", () => {
    expect([calculate.name, list.name]).toEqual(["calculate_vat", "list_vat_rates"]);
    expect(calculate.readOnly && list.readOnly).toBe(true);
    expect(calculate.input).toMatchObject({ required: ["amount", "mode"] });
  });

  it("adds a country's standard rate", () => {
    expect(calculate.run({ amount: 1000, mode: "add", country: "pe" }, signal)).toEqual({
      subtotal: 1000,
      tax: 180,
      total: 1180,
      rate: 18,
      tax_name: "IGV",
      tax_in_price: false,
      country: "pe",
      country_name: "Perú",
      summary: "Subtotal 1,000.00 + IGV 18 % 180.00 = total 1,180.00",
    });
  });

  it("takes the tax out of a total, with a reduced rate when given", () => {
    expect(calculate.run({ amount: 100, mode: "remove", country: "mx" }, signal)).toMatchObject({
      subtotal: 86.21,
      tax: 13.79,
      total: 100,
      tax_name: "IVA",
    });
    expect(calculate.run({ amount: 108, mode: "remove", country: "mx", rate: 8 }, signal)).toMatchObject({
      subtotal: 100,
      tax: 8,
      rate: 8,
    });
    expect(calculate.run({ amount: 105, mode: "remove", rate: 5 }, signal)).toMatchObject({
      subtotal: 100,
      tax: 5,
      tax_name: "IVA",
    });
  });

  it("treats Bolivia's IVA as part of the price", () => {
    expect(calculate.run({ amount: 100, mode: "remove", country: "bo" }, signal)).toMatchObject({
      subtotal: 87,
      tax: 13,
      tax_in_price: true,
    });
  });

  it("lists every country's rate", () => {
    const rates = list.run({}, signal);
    expect(rates).toHaveLength(19);
    expect(rates).toContainEqual({ country: "ec", country_name: "Ecuador", tax_name: "IVA", rate: 15, tax_in_price: false });
    expect(rates).toContainEqual({
      country: "bo",
      country_name: "Bolivia",
      tax_name: "IVA",
      rate: 13,
      tax_in_price: true,
      rate_on_subtotal: 14.9425287356,
    });
  });

  it("explains what to fix", () => {
    expect(calculate.run({ amount: "100", mode: "add", country: "pe" }, signal)).toEqual({ error: expect.stringContaining("amount") });
    expect(calculate.run({ amount: 100, mode: "plus", country: "pe" }, signal)).toEqual({ error: expect.stringContaining("mode") });
    expect(calculate.run({ amount: 100, mode: "add", country: "br" }, signal)).toEqual({ error: expect.stringContaining("country") });
    expect(calculate.run({ amount: 100, mode: "add", rate: 120 }, signal)).toEqual({ error: expect.stringContaining("rate") });
    expect(calculate.run({ amount: 100, mode: "add" }, signal)).toEqual({ error: expect.stringContaining("which rate") });
  });
});
