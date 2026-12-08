import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, linkValues, start, valuesFrom } from "./link";

describe("margin link", () => {
  it("reads back a price worked out from a margin", () => {
    const values = { ...start, cost: "52,40", commission: "4,5", margin: "35" };
    const written = writeLink(linkFields, linkValues(values), "es-AR");
    expect(written).toBe("tab=pricing&cost=52.4&pack=5&commission=4.5&fee=0.3&tax=18&goal=price&margin=35");
    expect(valuesFrom(readLink(linkFields, written, "es-AR"))).toEqual({ ...values, cost: "52,4", fee: "0,3" });
  });

  it("reads back a margin worked out from a price", () => {
    const written = writeLink(linkFields, linkValues({ ...start, goal: "margin", price: "99.9" }), "en-US");
    expect(written).toBe("tab=pricing&cost=45&pack=5&commission=3.9&fee=0.3&tax=18&goal=margin&price=99.9");
  });

  it("reads back a break-even point", () => {
    const values = { ...start, tab: "breakeven" as const, fixed: "8,500", unitprice: "75", unitcost: "40.5" };
    const written = writeLink(linkFields, linkValues(values), "en-US");
    expect(written).toBe("tab=breakeven&fixed=8500&unitprice=75&unitcost=40.5");
    expect(valuesFrom(readLink(linkFields, written, "en-US"))).toEqual({ ...values, fixed: "8500" });
  });

  it("ignores broken values", () => {
    expect(valuesFrom(readLink(linkFields, "#tab=chart&cost=x&goal=profit", "en-US"))).toEqual(start);
  });
});
