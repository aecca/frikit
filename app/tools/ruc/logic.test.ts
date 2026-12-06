import { describe, expect, it } from "vitest";
import { checkRuc, rucCheckDigit } from "./logic";

describe("checkRuc", () => {
  it("accepts real company RUCs", () => {
    expect(checkRuc("20131312955")).toEqual({ valid: true, ruc: "20131312955", kind: "company" });
    expect(checkRuc("20100047218")).toEqual({ valid: true, ruc: "20100047218", kind: "company" });
  });

  it("reads the DNI inside a person's RUC", () => {
    expect(checkRuc("10123456781")).toEqual({ valid: true, ruc: "10123456781", kind: "person", dni: "12345678" });
  });

  it("accepts spaces, dots and dashes around the digits", () => {
    expect(checkRuc(" 20131312955 ").valid).toBe(true);
    expect(checkRuc("20-13131295-5").valid).toBe(true);
  });

  it("explains why a RUC is not valid", () => {
    expect(checkRuc("20131312954")).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkRuc("2013131295")).toEqual({ valid: false, problem: "length" });
    expect(checkRuc("30131312955")).toEqual({ valid: false, problem: "prefix" });
    expect(checkRuc("2013131295A")).toEqual({ valid: false, problem: "characters" });
  });

  it("maps check digits 10 and 11 to 0 and 1", () => {
    expect(rucCheckDigit("2000000001")).toBe(0);
    expect(rucCheckDigit("1012345678")).toBe(1);
  });
});
