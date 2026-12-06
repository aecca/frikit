import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { creditGroups } from "./credits";

const read = (file: string) => JSON.parse(readFileSync(new URL(`../../${file}`, import.meta.url), "utf8"));
const dependencies = Object.keys(read("package.json").dependencies);
const vendorSources: { id: string }[] = read("vendor.json").sources;
const credits = creditGroups.flatMap((group) => group.credits);
const buildOnly = ["@react-router/node"];

describe("credits", () => {
  it("credits every package the site ships", () => {
    const credited = new Set(credits.flatMap((credit) => credit.packages ?? []));
    expect(dependencies.filter((name) => !credited.has(name) && !buildOnly.includes(name))).toEqual([]);
  });

  it("credits every runtime and model the site downloads", () => {
    const credited = new Set(credits.flatMap((credit) => credit.vendor ?? []));
    expect(vendorSources.map((source) => source.id.split("@")[0]).filter((id) => !credited.has(id))).toEqual([]);
  });

  it("only credits packages the site still uses", () => {
    expect(credits.flatMap((credit) => credit.packages ?? []).filter((name) => !dependencies.includes(name))).toEqual([]);
  });
});
