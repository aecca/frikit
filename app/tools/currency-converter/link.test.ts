import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, type LinkValues } from "./link";

describe("currency link", () => {
  it("reads back the conversion and the chart", () => {
    const values: LinkValues = { amount: "2500.75", from: "USD", to: "ARS", quote: "sell", ars: "blue", chart: "ARS_BLUE", days: "365" };
    const written = writeLink(linkFields, values, "en-US");
    expect(written).toBe("amount=2500.75&from=USD&to=ARS&quote=sell&ars=blue&chart=ARS_BLUE&days=365");
    expect(readLink(linkFields, written, "en-US")).toEqual(values);
    expect(readLink(linkFields, written, "pt-BR")).toEqual({ ...values, amount: "2500,75" });
  });

  it("ignores unknown currencies and ranges", () => {
    expect(readLink(linkFields, "#from=XYZ&to=usd&quote=best&ars=cripto&chart=USD&days=14", "en-US")).toEqual({});
  });
});
