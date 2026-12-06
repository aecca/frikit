import { describe, expect, it } from "vitest";
import { cedulaCheckDigit, checkEcuadorId } from "./logic";

describe("checkEcuadorId", () => {
  it("accepts real cédulas and says where they were registered", () => {
    expect(checkEcuadorId("1714307103")).toEqual({ valid: true, formatted: "1714307103", kind: "cedula", province: "Pichincha" });
    expect(checkEcuadorId("0602910945")).toMatchObject({ valid: true, kind: "cedula", province: "Chimborazo" });
    expect(checkEcuadorId("0926687856")).toMatchObject({ valid: true, kind: "cedula", province: "Guayas" });
    expect(checkEcuadorId("0910005917")).toMatchObject({ valid: true, kind: "cedula", province: "Guayas" });
  });

  it("accepts the 6 that foreign residents' cédulas have as third digit", () => {
    expect(checkEcuadorId("0962467429")).toMatchObject({ valid: true, kind: "cedula", province: "Guayas" });
  });

  it("accepts cédulas from code 30 without naming a province", () => {
    expect(checkEcuadorId("3005123454")).toEqual({ valid: true, formatted: "3005123454", kind: "cedula" });
  });

  it("accepts spaces, dots and a hyphen before the check digit", () => {
    expect(checkEcuadorId("171430710-3")).toMatchObject({ valid: true, formatted: "1714307103" });
    expect(checkEcuadorId(" 1714307103-001 ")).toMatchObject({ valid: true, formatted: "1714307103001" });
  });

  it("explains why a cédula is not valid", () => {
    expect(checkEcuadorId("1714307104")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkEcuadorId("171430710")).toEqual({ valid: false, problem: "length" });
    expect(checkEcuadorId("123A567890")).toEqual({ valid: false, problem: "characters" });
    expect(checkEcuadorId("1784307108")).toEqual({ valid: false, problem: "prefix" });
    expect(checkEcuadorId("8814307107")).toEqual({ valid: false, problem: "prefix" });
    expect(checkEcuadorId("2514307103")).toEqual({ valid: false, problem: "prefix" });
    expect(checkEcuadorId("0014307103")).toEqual({ valid: false, problem: "prefix" });
  });

  it("reads a person's RUC as the cédula plus 001", () => {
    expect(checkEcuadorId("1714307103001")).toEqual({ valid: true, formatted: "1714307103001", kind: "person", province: "Pichincha" });
    expect(checkEcuadorId("0101016905001")).toMatchObject({ valid: true, kind: "person", province: "Azuay" });
    expect(checkEcuadorId("1803557964001")).toMatchObject({ valid: true, kind: "person", province: "Tungurahua" });
    expect(checkEcuadorId("0962467429001")).toMatchObject({ valid: true, kind: "person", province: "Guayas" });
    expect(checkEcuadorId("1714307104001")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkEcuadorId("1714307103000")).toEqual({ valid: false, problem: "format" });
    expect(checkEcuadorId("1714307103002")).toEqual({ valid: false, problem: "format" });
  });

  it("reads a third digit of 9 as a company or a foreigner without a cédula, which have no check digit", () => {
    expect(checkEcuadorId("1792060346001")).toEqual({ valid: true, formatted: "1792060346001", kind: "company", province: "Pichincha" });
    expect(checkEcuadorId("0993381661001")).toMatchObject({ valid: true, kind: "company", province: "Guayas" });
    expect(checkEcuadorId("1793221293001")).toMatchObject({ valid: true, kind: "company" });
    expect(checkEcuadorId("0992397535000")).toEqual({ valid: false, problem: "format" });
  });

  it("reads a third digit of 6 and 0001 at the end as a public institution, which has no check digit", () => {
    expect(checkEcuadorId("1760001550001")).toEqual({ valid: true, formatted: "1760001550001", kind: "public", province: "Pichincha" });
    expect(checkEcuadorId("0160000510001")).toMatchObject({ valid: true, kind: "public", province: "Azuay" });
    expect(checkEcuadorId("1760001550000")).toEqual({ valid: false, problem: "format" });
  });

  it("recognizes the generic RUC for final consumers", () => {
    expect(checkEcuadorId("9999999999999")).toEqual({ valid: true, formatted: "9999999999999", kind: "finalConsumer" });
    expect(checkEcuadorId("9999999999")).toEqual({ valid: false, problem: "prefix" });
  });

  it("explains why a RUC is not valid", () => {
    expect(checkEcuadorId("179206034601")).toEqual({ valid: false, problem: "length" });
    expect(checkEcuadorId("17920603A6001")).toEqual({ valid: false, problem: "characters" });
    expect(checkEcuadorId("0170000610001")).toEqual({ valid: false, problem: "prefix" });
    expect(checkEcuadorId("8810034069001")).toEqual({ valid: false, problem: "prefix" });
    expect(checkEcuadorId("8892397539001")).toEqual({ valid: false, problem: "prefix" });
  });

  it("weighs the first nine digits 2, 1, 2… and subtracts 9 from products over 9", () => {
    expect(cedulaCheckDigit("171430710")).toBe(3);
    expect(cedulaCheckDigit("176000155")).toBe(0);
  });
});
