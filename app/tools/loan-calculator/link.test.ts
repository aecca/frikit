import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, linkValues, startingValues, valuesFrom } from "./link";
import { bankPresets } from "./logic";

const peru = bankPresets.find((preset) => preset.id === "pe_bcp")!;
const mexico = bankPresets.find((preset) => preset.id === "mx_bbva")!;

describe("loan link", () => {
  it("reads back a loan with grace, prepayment and a second offer", () => {
    const values = {
      ...startingValues(peru),
      amount: "35.000",
      rate: "18,5 %",
      double: true,
      grace: "partial" as const,
      gracemonths: "3",
      prepay: "5000",
      prepaymonth: "6",
      prepaymode: "reducePayment" as const,
      compare: true,
      rate2: "15",
    };
    const written = writeLink(linkFields, linkValues(values), "es-AR");
    expect(written).toContain("bank=pe_bcp&amount=35000&down=0&rate=18.5&kind=effective");
    expect(written).toContain("&double=1&grace=partial&gracemonths=3&prepay=5000&prepaymonth=6&prepaymode=reducePayment&compare=1&rate2=15&");
    expect(valuesFrom(readLink(linkFields, written, "es-AR"), mexico)).toEqual({
      ...values,
      amount: "35000",
      rate: "18,5",
      insurance: "0,05",
      insurance2: "0,07",
      rate2: "15",
    });
  });

  it("leaves out what the current loan does not use", () => {
    const written = writeLink(linkFields, linkValues(startingValues(mexico)), "en-US");
    expect(written).not.toMatch(/double|gracemonths|prepaymonth|prepaymode|rate2|insurance2|opening2/);
    expect(written).toContain("bank=mx_bbva&");
  });

  it("starts from the linked bank and ignores broken values", () => {
    const found = readLink(linkFields, "#bank=mx_bbva&rate=abc&months=24&kind=yearly", "en-US");
    expect(valuesFrom(found, peru)).toEqual({ ...startingValues(mexico), months: "24" });
    expect(valuesFrom({}, peru)).toEqual(startingValues(peru));
  });
});
