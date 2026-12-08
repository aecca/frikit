import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields } from "./link";

describe("fee receipt link", () => {
  it("reads back the direction, the amount and the suspension", () => {
    const written = writeLink(linkFields, { direction: "net", amount: "3.680,25", suspended: true }, "es-AR");
    expect(written).toBe("direction=net&amount=3680.25&suspended=1");
    expect(readLink(linkFields, written, "es-AR")).toEqual({ direction: "net", amount: "3680,25", suspended: true });
    expect(readLink(linkFields, written, "en-US")).toEqual({ direction: "net", amount: "3680.25", suspended: true });
  });

  it("ignores values the calculator rejects", () => {
    expect(readLink(linkFields, "#direction=both&amount=-20&suspended=true", "en-US")).toEqual({});
  });
});
