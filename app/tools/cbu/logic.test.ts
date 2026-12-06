import { describe, expect, it } from "vitest";
import { cbuCheckDigits, checkCbu } from "./logic";
import { entities } from "./entities";

describe("checkCbu", () => {
  it("accepts real CBUs published for donations and finds their bank", () => {
    expect(checkCbu("0110599520000038632921")).toEqual({
      valid: true,
      formatted: "0110599520000038632921",
      kind: "cbu",
      bank: { code: "011", name: "Banco Nación" },
      branch: "0599",
    });
    expect(checkCbu("0150546702000000042422")).toMatchObject({ valid: true, bank: { code: "015", name: "ICBC" } });
    expect(checkCbu("0170074920000030293449")).toMatchObject({ valid: true, bank: { name: "BBVA" } });
    expect(checkCbu("0070034420000002310035")).toMatchObject({ valid: true, bank: { name: "Banco Galicia" } });
    expect(checkCbu("2850590940090418135201")).toMatchObject({ valid: true, bank: { name: "Banco Macro" } });
  });

  it("accepts the two blocks apart, with spaces or a hyphen", () => {
    expect(checkCbu("01105995-20000038632921")).toMatchObject({ valid: true, formatted: "0110599520000038632921" });
    expect(checkCbu("01505467 02000000042422")).toMatchObject({ valid: true, formatted: "0150546702000000042422" });
  });

  it("reads a number that starts with 000 as a CVU from a digital wallet", () => {
    expect(checkCbu("0000003101234567890126")).toEqual({
      valid: true,
      formatted: "0000003101234567890126",
      kind: "cvu",
      provider: "0003",
    });
    expect(checkCbu("0000079600000123456784")).toMatchObject({ valid: true, kind: "cvu", provider: "0079" });
  });

  it("checks both blocks", () => {
    expect(checkCbu("1940099324001313220028")).toEqual({ valid: false, problem: "prefix" });
    expect(checkCbu("0940099424001313220028")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkCbu("0940099324001313220038")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkCbu("0000003201234567890126")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkCbu("0000003101234567890127")).toEqual({ valid: false, problem: "checkDigit" });
  });

  it("explains why a CBU is not valid", () => {
    expect(checkCbu("011059952000003863292")).toEqual({ valid: false, problem: "length" });
    expect(checkCbu("01105995200000386329211")).toEqual({ valid: false, problem: "length" });
    expect(checkCbu("011059952000003863292A")).toEqual({ valid: false, problem: "characters" });
    expect(checkCbu("0000000000000000000000")).toEqual({ valid: false, problem: "repeated" });
    expect(checkCbu("9990001800000000000017")).toEqual({ valid: false, problem: "prefix" });
  });

  it("rejects banks that are no longer in the BCRA's list, like the former HSBC Argentina", () => {
    expect(cbuCheckDigits("1500099200000000000017")).toBe("27");
    expect(checkCbu("1500099200000000000017")).toEqual({ valid: false, problem: "prefix" });
  });

  it("uses the BCRA weights, 9713 repeated, for both check digits", () => {
    expect(cbuCheckDigits("0940099324001313220028")).toBe("38");
    expect(cbuCheckDigits("0000003101234567890126")).toBe("16");
  });

  it("has the banks and other entities in the BCRA's current list", () => {
    expect(entities.size).toBe(74);
    for (const code of entities.keys()) expect(code).toMatch(/^\d{3}$/);
  });
});
