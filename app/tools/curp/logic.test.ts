import { describe, expect, it } from "vitest";
import { checkCurp, curpCheckDigit, curpStates } from "./logic";

const today = new Date(2026, 11, 4);

describe("checkCurp", () => {
  it("reads sex, birth date and state from a valid CURP", () => {
    expect(checkCurp("HEGG560427MVZRRL04", today)).toEqual({
      valid: true,
      curp: "HEGG560427MVZRRL04",
      sex: "M",
      birth: "1956-04-27",
      state: "VZ",
    });
    expect(checkCurp("PEDJ850630HNLRMN08", today)).toMatchObject({ valid: true, sex: "H", birth: "1985-06-30", state: "NL" });
    expect(checkCurp("GAXJ781120HGTRXL01", today)).toMatchObject({ valid: true, sex: "H", birth: "1978-11-20", state: "GT" });
  });

  it("uses a letter in position 17 for people born from 2000 on", () => {
    expect(checkCurp("LORF031105MJCPZRA8", today)).toMatchObject({ valid: true, birth: "2003-11-05", state: "JC" });
    expect(checkCurp("SOVA121008HOCTLLA7", today)).toMatchObject({ valid: true, birth: "2012-10-08", state: "OC" });
    expect(checkCurp("VEMC070315MYNLRRB3", today)).toMatchObject({ valid: true, birth: "2007-03-15", state: "YN" });
  });

  it("accepts X for non-binary people and NE for people born abroad", () => {
    expect(checkCurp("RISA990214XDFVTL09", today)).toMatchObject({ valid: true, sex: "X", state: "DF" });
    expect(checkCurp("MAKS000229MNERMFA2", today)).toMatchObject({ valid: true, birth: "2000-02-29", state: "NE" });
  });

  it("accepts spaces, dashes and lowercase", () => {
    expect(checkCurp(" hegg560427mvzrrl04 ", today).valid).toBe(true);
    expect(checkCurp("HEGG-560427-MVZRRL-04", today).valid).toBe(true);
  });

  it("explains why a CURP is not valid", () => {
    expect(checkCurp("HEGG560427MVZRRL05", today)).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkCurp("HEGG561327MVZRRL04", today)).toEqual({ valid: false, problem: "date" });
    expect(checkCurp("MAKS000229MNERMF02", today)).toEqual({ valid: false, problem: "date" });
    expect(checkCurp("LORF301105MJCPZRA5", today)).toEqual({ valid: false, problem: "date" });
    expect(checkCurp("HEGG560427QVZRRL04", today)).toEqual({ valid: false, problem: "format" });
    expect(checkCurp("HEGG560427MZZRRL04", today)).toEqual({ valid: false, problem: "format" });
    expect(checkCurp("HBGG560427MVZRRL04", today)).toEqual({ valid: false, problem: "format" });
    expect(checkCurp("HEGG560427MVZRAL04", today)).toEqual({ valid: false, problem: "format" });
    expect(checkCurp("HEGG560427MVZRRL0", today)).toEqual({ valid: false, problem: "length" });
    expect(checkCurp("HEGG560427MVZRRL04X", today)).toEqual({ valid: false, problem: "length" });
    expect(checkCurp("HEGG560427MVZRRÑ04", today)).toEqual({ valid: false, problem: "characters" });
  });

  it("only takes homonym letters from A to J", () => {
    expect(checkCurp("LORF031105MJCPZRJ0", today)).toMatchObject({ valid: true });
    expect(checkCurp("LORF031105MJCPZRK8", today)).toEqual({ valid: false, problem: "format" });
    expect(checkCurp("HEGG560427MVZRRLO4", today)).toEqual({ valid: false, problem: "format" });
  });

  it("maps a sum ending in 0 to the digit 0", () => {
    expect(curpCheckDigit("PEDJ850630HNLRMN4")).toBe(0);
    expect(checkCurp("PEDJ850630HNLRMN40", today)).toMatchObject({ valid: true });
  });

  it("knows the 32 states and births abroad", () => {
    expect(curpStates).toHaveLength(33);
    expect(new Set(curpStates).size).toBe(33);
  });
});
