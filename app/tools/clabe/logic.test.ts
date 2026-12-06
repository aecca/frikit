import { describe, expect, it } from "vitest";
import { banks } from "./banks";
import { checkClabe, clabeCheckDigit } from "./logic";
import { plazas } from "./plazas";

describe("checkClabe", () => {
  it("accepts real CLABEs published for donations and finds their bank and plaza", () => {
    expect(checkClabe("012180004040404062")).toEqual({
      valid: true,
      formatted: "012180004040404062",
      bank: { code: "012", name: "BBVA México" },
      plaza: { code: "180", city: "Ciudad de México", state: "Ciudad de México" },
    });
    expect(checkClabe("072580000000000192")).toMatchObject({
      valid: true,
      bank: { name: "Banorte" },
      plaza: { city: "Monterrey", state: "Nuevo León" },
    });
    expect(checkClabe("030225900012111528")).toMatchObject({
      valid: true,
      bank: { name: "BanBajío" },
      plaza: { city: "León", state: "Guanajuato" },
    });
    expect(checkClabe("002180010000001205")).toMatchObject({ valid: true, bank: { name: "Banamex" } });
    expect(checkClabe("113180000000013422")).toMatchObject({ valid: true, bank: { name: "Ve por Más" } });
    expect(checkClabe("002010077777777771")).toMatchObject({
      valid: true,
      plaza: { city: "Aguascalientes", state: "Aguascalientes" },
    });
  });

  it("accepts the spaces and dashes people write CLABEs with", () => {
    expect(checkClabe("0121 8000 4040 4040 62")).toMatchObject({ valid: true, formatted: "012180004040404062" });
    expect(checkClabe("072 580 000 000 00019-2")).toMatchObject({ valid: true, formatted: "072580000000000192" });
    expect(checkClabe(" 012.180.004040404062 ")).toMatchObject({ valid: true });
  });

  it("gives only the bank when the plaza is not in the ABM catalog", () => {
    expect(checkClabe("722969012345678902")).toEqual({
      valid: true,
      formatted: "722969012345678902",
      bank: { code: "722", name: "Mercado Pago" },
      plaza: { code: "969" },
    });
  });

  it("knows digital banks and other SPEI participants", () => {
    expect(checkClabe("638180001234567891")).toMatchObject({ valid: true, bank: { name: "Nu México" } });
  });

  it("explains why a CLABE is not valid", () => {
    expect(checkClabe("012180004040404063")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkClabe("012180004040404026")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkClabe("01218000404040406")).toEqual({ valid: false, problem: "length" });
    expect(checkClabe("0121800040404040622")).toEqual({ valid: false, problem: "length" });
    expect(checkClabe("01218000404040406A")).toEqual({ valid: false, problem: "characters" });
    expect(checkClabe("999180000000000002")).toEqual({ valid: false, problem: "prefix" });
  });

  it("rejects banks that are no longer in Banxico's catalog, like Banco Ahorro Famsa", () => {
    expect(clabeCheckDigit("131580000000004440")).toBe(0);
    expect(checkClabe("131580000000004440")).toEqual({ valid: false, problem: "prefix" });
  });

  it("weighs the digits 3, 7, 1 and keeps only the last digit of each product", () => {
    expect(clabeCheckDigit("01218000000000001")).toBe(5);
    expect(clabeCheckDigit("01218000000000006")).toBe(0);
    expect(checkClabe("012180000000000060")).toMatchObject({ valid: true });
  });

  it("has every SPEI institution in Banxico's catalog and the ABM plazas", () => {
    expect(banks.size).toBe(97);
    expect(plazas.size).toBe(402);
    for (const code of [...banks.keys(), ...plazas.keys()]) expect(code).toMatch(/^\d{3}$/);
  });
});
