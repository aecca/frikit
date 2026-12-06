import { describe, expect, it } from "vitest";
import { checkRfc, rfcCheckDigit } from "./logic";

const today = new Date(2026, 11, 4);

describe("checkRfc", () => {
  it("accepts the worked example of the SAT check digit algorithm", () => {
    expect(checkRfc("GODE561231GR8", today)).toEqual({ valid: true, rfc: "GODE561231GR8", kind: "person", date: "1956-12-31" });
  });

  it("tells people from companies and reads the date inside", () => {
    expect(checkRfc("LORF031105QK1", today)).toEqual({ valid: true, rfc: "LORF031105QK1", kind: "person", date: "2003-11-05" });
    expect(checkRfc("CTR140305K79", today)).toEqual({ valid: true, rfc: "CTR140305K79", kind: "company", date: "2014-03-05" });
    expect(checkRfc("IBC650721HN3", today)).toEqual({ valid: true, rfc: "IBC650721HN3", kind: "company", date: "1965-07-21" });
  });

  it("accepts Ñ and & in the name part", () => {
    expect(checkRfc("ÑEMA850317H54", today)).toEqual({ valid: true, rfc: "ÑEMA850317H54", kind: "person", date: "1985-03-17" });
    expect(checkRfc("M&R980515A34", today)).toEqual({ valid: true, rfc: "M&R980515A34", kind: "company", date: "1998-05-15" });
  });

  it("accepts spaces, dashes and lowercase", () => {
    expect(checkRfc(" gode 561231 gr8 ", today).valid).toBe(true);
    expect(checkRfc("GODE-561231-GR8", today).valid).toBe(true);
    expect(checkRfc("ñema850317h54", today).valid).toBe(true);
  });

  it("recognizes the generic RFCs", () => {
    expect(checkRfc("XAXX010101000", today)).toEqual({ valid: true, rfc: "XAXX010101000", kind: "general" });
    expect(checkRfc("XEXX010101000", today)).toEqual({ valid: true, rfc: "XEXX010101000", kind: "foreign" });
  });

  it("takes the latest century that doesn't put the date in the future", () => {
    expect(checkRfc("MOGA261204KP3", today)).toMatchObject({ valid: true, date: "2026-12-04" });
    expect(checkRfc("LUCA261205RT7", today)).toMatchObject({ valid: true, date: "1926-12-05" });
    expect(checkRfc("TVA000229QA0", today)).toMatchObject({ valid: true, date: "2000-02-29" });
  });

  it("explains why an RFC is not valid", () => {
    expect(checkRfc("GODE561231GR9", today)).toEqual({ valid: false, problem: "checkDigit" });
    expect(checkRfc("GODE561331GR8", today)).toEqual({ valid: false, problem: "date" });
    expect(checkRfc("TVA990229QA1", today)).toEqual({ valid: false, problem: "date" });
    expect(checkRfc("GODE561231GR", today)).toEqual({ valid: false, problem: "length" });
    expect(checkRfc("GODE561231GR8X", today)).toEqual({ valid: false, problem: "length" });
    expect(checkRfc("GODE561231", today)).toEqual({ valid: false, problem: "length" });
    expect(checkRfc("G0DE561231GR8", today)).toEqual({ valid: false, problem: "format" });
    expect(checkRfc("GODE561231ÑR8", today)).toEqual({ valid: false, problem: "format" });
    expect(checkRfc("GODE561231GRB", today)).toEqual({ valid: false, problem: "format" });
    expect(checkRfc("CTR140305K790", today)).toEqual({ valid: false, problem: "format" });
    expect(checkRfc("GODE561231G#8", today)).toEqual({ valid: false, problem: "characters" });
  });

  it("maps remainders 0 and 1 to 0 and A, as in the SAT's CFDI guide", () => {
    expect(rfcCheckDigit("PAL7202161U")).toBe("0");
    expect(rfcCheckDigit("COR391215F4")).toBe("A");
  });
});
