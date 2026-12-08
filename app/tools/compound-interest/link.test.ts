import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, linkValues, start, valuesFrom } from "./link";
import { readFlows } from "./logic";

describe("compound interest link", () => {
  it("reads back a savings plan", () => {
    const values = { ...start, initial: "25.000", rate: "7,25", kind: "effective" as const, years: "20" };
    const written = writeLink(linkFields, linkValues(values), "es-AR");
    expect(written).toBe("mode=compound&initial=25000&monthly=500&rate=7.25&kind=effective&years=20&inflation=3");
    expect(valuesFrom(readLink(linkFields, written, "es-AR"))).toEqual({ ...values, initial: "25000" });
  });

  it("keeps the compounding only for nominal rates", () => {
    expect(writeLink(linkFields, linkValues({ ...start, freq: "4" }), "en-US")).toContain("&kind=nominal&freq=4&");
  });

  it("reads back plain cash flows with the reader's decimal mark", () => {
    const values = { ...start, mode: "irr" as const, discount: "12,5", flows: "Flujo\n-50.000\n16.000,50\n18.000" };
    const written = writeLink(linkFields, linkValues(values), "es-AR");
    expect(written).toBe("mode=irr&discount=12.5&flows=-50000,16000.5,18000");
    const found = readLink(linkFields, written, "en-US");
    expect(found.flows).toBe("-50000\n16000.5\n18000");
    expect(readFlows(found.flows ?? "", "en-US").flows).toEqual(readFlows(values.flows, "es-AR").flows);
  });

  it("reads back dated cash flows without depending on the reader's date order", () => {
    const flows = "01/03/2008; -10000\n01/04/2008; 2750,125";
    const written = writeLink(linkFields, { flows }, "es-AR");
    expect(written).toBe("flows=2008-03-01:-10000,2008-04-01:2750.125");
    const found = readLink(linkFields, written, "en-US");
    expect(found.flows).toBe("2008-03-01 -10000\n2008-04-01 2750.1250");
    expect(readFlows(found.flows ?? "", "en-US").flows).toEqual(readFlows(flows, "es-AR").flows);
  });

  it("does not store flows it cannot read", () => {
    expect(writeLink(linkFields, { flows: "-100\nPago Ana\n200" }, "en-US")).toBe("");
    expect(writeLink(linkFields, { flows: "01/01/2008; -100\n200" }, "en-US")).toBe("");
  });

  it("ignores broken flows and rates", () => {
    expect(readLink(linkFields, "#flows=-100,abc&discount=-100", "en-US")).toEqual({});
    expect(readLink(linkFields, "#flows=2008-02-30:-100,2008-03-01:50", "en-US")).toEqual({});
    expect(readLink(linkFields, "#flows=2008-03-01:-100,200", "en-US")).toEqual({});
  });
});
