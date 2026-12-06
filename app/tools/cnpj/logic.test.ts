import { describe, expect, it } from "vitest";
import { checkCnpj, cnpjCheckDigits } from "./logic";

describe("checkCnpj", () => {
  it("accepts numeric CNPJs and writes them with the usual mask", () => {
    expect(checkCnpj("00000000000191")).toEqual({
      valid: true,
      formatted: "00.000.000/0001-91",
      order: "0001",
      headOffice: true,
    });
    expect(checkCnpj("00.394.460/0058-87")).toEqual({
      valid: true,
      formatted: "00.394.460/0058-87",
      order: "0058",
      headOffice: false,
    });
    expect(checkCnpj("12.345.678/0001-95")).toEqual({
      valid: true,
      formatted: "12.345.678/0001-95",
      order: "0001",
      headOffice: true,
    });
  });

  it("accepts the alphanumeric examples published by Receita Federal", () => {
    expect(checkCnpj("12.ABC.345/01DE-35")).toEqual({
      valid: true,
      formatted: "12.ABC.345/01DE-35",
      order: "01DE",
      headOffice: false,
    });
    expect(checkCnpj("AA345678/000A-29")).toEqual({
      valid: true,
      formatted: "AA.345.678/000A-29",
      order: "000A",
      headOffice: false,
    });
    expect(checkCnpj("12.345.678/000A-08")).toEqual({
      valid: true,
      formatted: "12.345.678/000A-08",
      order: "000A",
      headOffice: false,
    });
  });

  it("accepts spaces and lowercase letters", () => {
    expect(checkCnpj("12abc34501de35")).toMatchObject({ valid: true, formatted: "12.ABC.345/01DE-35" });
    expect(checkCnpj(" 12 ABC 345 01DE 35 ")).toMatchObject({ valid: true, formatted: "12.ABC.345/01DE-35" });
  });

  it("turns each character into its ASCII code minus 48", () => {
    expect(cnpjCheckDigits("12ABC34501DE")).toBe("35");
    expect(cnpjCheckDigits("AA3456780003")).toBe("86");
    expect(cnpjCheckDigits("000000000001")).toBe("91");
    expect(cnpjCheckDigits("123456780001")).toBe("95");
  });

  it("uses 0 as the check digit when the remainder is 0 or 1", () => {
    expect(cnpjCheckDigits("123456030001")).toBe("04");
    expect(cnpjCheckDigits("123456050001")).toBe("01");
    expect(cnpjCheckDigits("123456000001")).toBe("70");
    expect(cnpjCheckDigits("123456020001")).toBe("60");
    expect(cnpjCheckDigits("XYZ123450001")).toBe("09");
    expect(cnpjCheckDigits("Z0Z0Z0Z00001")).toBe("20");
  });

  it("explains why a CNPJ is not valid", () => {
    expect(checkCnpj("12.ABC.345/01DE-36")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkCnpj("AA.345.678/0003-29")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkCnpj("12.ABC.345/01DE-3A")).toEqual({ valid: false, problem: "format" });
    expect(checkCnpj("12.ABC.345/01DE")).toEqual({ valid: false, problem: "length" });
    expect(checkCnpj("123.456.789-09")).toEqual({ valid: false, problem: "length" });
    expect(checkCnpj("12.ABC.345/01DÉ-35")).toEqual({ valid: false, problem: "characters" });
    expect(checkCnpj("12_ABC_345_01DE_35")).toEqual({ valid: false, problem: "characters" });
  });

  it("rejects a base of twelve equal digits, even when the check digits add up", () => {
    expect(cnpjCheckDigits("111111111111")).toBe("80");
    expect(checkCnpj("11.111.111/1111-80")).toEqual({ valid: false, problem: "repeated" });
    expect(checkCnpj("00.000.000/0000-00")).toEqual({ valid: false, problem: "repeated" });
    expect(checkCnpj("99999999999999")).toEqual({ valid: false, problem: "repeated" });
  });

  it("counts only digits as repeated, like Receita Federal's own form", () => {
    expect(checkCnpj("AA.AAA.AAA/AAAA-45")).toMatchObject({ valid: true, order: "AAAA", headOffice: false });
  });
});
