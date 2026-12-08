import { describe, expect, it } from "vitest";
import { payFrom, startingPay } from "~/components/peru-pay";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields } from "./link";

describe("cts link", () => {
  it("reads back the period, the pay and a typed gratification", () => {
    const written = writeLink(linkFields, { period: "2026-11-15", ...startingPay, salary: "2.800", gratification: "1.523,75" }, "es-AR");
    expect(written).toBe("period=2026-11-15&salary=2800&family=0&variable=&start=&regime=general&gratification=1523.75");
    const found = readLink(linkFields, written, "pt-BR");
    expect(found.period).toBe("2026-11-15");
    expect(found.gratification).toBe("1523,75");
    expect(payFrom(found)).toEqual({ ...startingPay, salary: "2800" });
  });

  it("leaves the gratification out while it is calculated", () => {
    const written = writeLink(linkFields, { period: "2027-05-15", ...startingPay }, "en-US");
    expect(written).not.toContain("gratification");
    expect(readLink(linkFields, written, "en-US").gratification).toBeUndefined();
  });
});
