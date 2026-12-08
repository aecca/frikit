import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, type LinkValues } from "./link";

describe("world clock link", () => {
  it("reads back places, the meeting time and its length", () => {
    const values: LinkValues = {
      zones: [
        { zone: "America/Lima", alias: null },
        { zone: "America/Sao_Paulo", alias: "Río de Janeiro" },
        { zone: "Asia/Kathmandu", alias: null },
      ],
      at: Date.parse("2026-12-07T15:45:00Z"),
      duration: "90",
    };
    const written = writeLink(linkFields, values, "es-419");
    expect(written).toBe("zones=America/Lima,America/Sao_Paulo~R%C3%ADo+de+Janeiro,Asia/Kathmandu&at=2026-12-07T15:45Z&duration=90");
    expect(readLink(linkFields, written, "es-419")).toEqual(values);
  });

  it("drops repeated places", () => {
    expect(readLink(linkFields, "#zones=America/Lima,America/Lima", "en-US").zones).toEqual([{ zone: "America/Lima", alias: null }]);
  });

  it("ignores unknown zones, foreign aliases and odd times", () => {
    expect(
      readLink(linkFields, "#zones=Mars/Base,America/Lima~Quito&at=2026-12-07T15:10Z&duration=20", "en-US"),
    ).toEqual({});
    expect(readLink(linkFields, "#zones=America/Lima~Arequipa~x&at=2026-02-30T10:00Z", "en-US")).toEqual({});
  });
});
