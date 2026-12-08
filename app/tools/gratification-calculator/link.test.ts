import { describe, expect, it } from "vitest";
import { payFrom, startingPay } from "~/components/peru-pay";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, type LinkValues } from "./link";

describe("gratification link", () => {
  it("reads back the period, the pay and the health plan", () => {
    const values: LinkValues = {
      period: "2026-12-15",
      salary: "3.250,40",
      family: true,
      variable: "150",
      start: "2026-08-10",
      regime: "small",
      health: "eps",
    };
    const written = writeLink(linkFields, values, "es-AR");
    expect(written).toBe("period=2026-12-15&salary=3250.4&family=1&variable=150&start=2026-08-10&regime=small&health=eps");
    const found = readLink(linkFields, written, "es-AR");
    expect(found).toEqual({ ...values, salary: "3250,4" });
    expect(payFrom(found)).toEqual({ salary: "3250,4", family: true, variable: "150", start: "2026-08-10", regime: "small" });
  });

  it("keeps the starting pay for broken values", () => {
    const found = readLink(linkFields, "#period=2026-12-40&salary=-1&family=si&start=ayer&regime=big&health=x", "en-US");
    expect(found).toEqual({});
    expect(payFrom(found)).toEqual(startingPay);
  });
});
