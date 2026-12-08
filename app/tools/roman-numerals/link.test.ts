import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields } from "./link";

describe("roman numerals link", () => {
  it("writes numbers and numerals in their plain form", () => {
    expect(writeLink(linkFields, { value: "1.994" }, "es-AR")).toBe("value=1994");
    expect(writeLink(linkFields, { value: " mcmxciv " }, "en-US")).toBe("value=MCMXCIV");
    expect(writeLink(linkFields, { value: "" }, "en-US")).toBe("value=");
  });

  it("reads back what it wrote in any language", () => {
    expect(readLink(linkFields, "value=2026", "pt-BR")).toEqual({ value: "2026" });
    expect(readLink(linkFields, "value=MMXXVI", "es-419")).toEqual({ value: "MMXXVI" });
  });

  it("leaves out text the converter cannot read", () => {
    expect(writeLink(linkFields, { value: "Ana" }, "es-419")).toBe("");
    expect(writeLink(linkFields, { value: "IIII" }, "es-419")).toBe("");
    expect(writeLink(linkFields, { value: "4000" }, "es-419")).toBe("");
    expect(readLink(linkFields, "#value=hola", "es-419")).toEqual({});
    expect(readLink(linkFields, "#value=0042", "es-419")).toEqual({});
    expect(readLink(linkFields, "#value=mcm", "es-419")).toEqual({});
  });
});
