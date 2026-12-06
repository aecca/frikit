import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [inWords] = agentTools("es");
const signal = new AbortController().signal;

describe("amount_in_words", () => {
  it("is one read-only tool that needs an amount and a currency", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["amount_in_words"]);
    expect(inWords.readOnly).toBe(true);
    expect(inWords.input).toMatchObject({ required: ["amount", "currency"] });
  });

  it("writes the invoice line in capitals and the text in lowercase", () => {
    expect(inWords.run({ amount: 120.5, currency: "PEN" }, signal)).toEqual({
      amount: 120.5,
      currency: "PEN",
      language: "es",
      text: "ciento veinte soles con cincuenta céntimos",
      invoice: "CIENTO VEINTE CON 50/100 SOLES",
    });
  });

  it("reads amounts typed as text, both ways", () => {
    expect(inWords.run({ amount: "1.234,56", currency: "MXN" }, signal)).toMatchObject({
      amount: 1234.56,
      invoice: "MIL DOSCIENTOS TREINTA Y CUATRO PESOS 56/100 M.N.",
    });
    expect(inWords.run({ amount: "S/ 1,234.56", currency: "PEN" }, signal)).toMatchObject({ amount: 1234.56 });
  });

  it("writes in another language and changes the case on request", () => {
    expect(inWords.run({ amount: 120.5, currency: "BRL", language: "pt" }, signal)).toEqual({
      amount: 120.5,
      currency: "BRL",
      language: "pt",
      text: "cento e vinte reais e cinquenta centavos",
    });
    expect(inWords.run({ amount: 21, currency: "USD", language: "en", uppercase: true }, signal)).toEqual({
      amount: 21,
      currency: "USD",
      language: "en",
      text: "TWENTY-ONE DOLLARS",
      invoice: "TWENTY-ONE AND 00/100 DOLLARS",
    });
    expect(inWords.run({ amount: 1, currency: "none", uppercase: false }, signal)).toMatchObject({
      text: "uno",
      invoice: "uno con 00/100",
    });
  });

  it("rounds currencies without cents to whole units", () => {
    expect(inWords.run({ amount: 1999.5, currency: "CLP" }, signal)).toMatchObject({
      amount: 2000,
      text: "dos mil pesos",
    });
  });

  it("explains what to fix", () => {
    expect(inWords.run({ amount: 5, currency: "XYZ" }, signal)).toEqual({ error: expect.stringContaining("ISO codes") });
    expect(inWords.run({ amount: 5, currency: "PEN", language: "fr" }, signal)).toEqual({ error: expect.stringContaining("es, pt or en") });
    expect(inWords.run({ amount: 5, currency: "PEN", uppercase: "yes" }, signal)).toHaveProperty("error");
    expect(inWords.run({ currency: "PEN" }, signal)).toEqual({ error: expect.stringContaining("isn't a number") });
    expect(inWords.run({ amount: "", currency: "PEN" }, signal)).toEqual({ error: expect.stringContaining("empty") });
    expect(inWords.run({ amount: -3, currency: "PEN" }, signal)).toEqual({ error: expect.stringContaining("negative") });
    expect(inWords.run({ amount: 1e15, currency: "PEN" }, signal)).toEqual({ error: expect.stringContaining("too large") });
    expect(inWords.run({ amount: 1e30, currency: "PEN" }, signal)).toEqual({ error: expect.stringContaining("too large") });
  });
});
