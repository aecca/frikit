import { describe, expect, it } from "vitest";
import { countries } from "./country";
import { dataFiles, type Entry, isDataPath, readData, sourcesOf } from "./country-data";
import { countryAt, countryHeadings, countryPath } from "./country-pages";
import { countryCopy, countryFragment, countrySources, countryTools, siteName, topics } from "./country-pages.server";
import { langs } from "./paths";
import { aliasTarget } from "./redirects";
import { toolById } from "./registry";
import { descriptionLimit, titleLimit } from "./seo.server";

const files = import.meta.glob<unknown>("../../data/*/*.json", { eager: true, import: "default" });

const ours = Object.keys(dataFiles)
  .filter(isDataPath)
  .filter((path) => countries.some((country) => path.startsWith(`${country.toLowerCase()}/`)));

describe("country pages", () => {
  it("finds each country at its own address", () => {
    for (const lang of langs)
      for (const country of countries) {
        const path = countryPath(lang, country);
        expect(countryAt(lang, path)).toBe(country);
        expect(countryAt(lang, `${path}.data`)).toBe(country);
        expect(countryAt(lang, `${path}/`)).toBe(country);
      }
    expect(countryAt("es", "/pt/peru")).toBeUndefined();
  });

  it("answers to the country codes and names", () => {
    expect(aliasTarget("/pe")).toBe("/peru");
    expect(aliasTarget("/per")).toBe("/peru");
    expect(aliasTarget("/arg")).toBe("/argentina");
    expect(aliasTarget("/ar")).toBe("/argentina");
    expect(aliasTarget("/Perú")).toBe("/peru");
    expect(aliasTarget("/méxico")).toBe("/mexico");
    expect(aliasTarget("/pt/br")).toBe("/pt/brasil");
    expect(aliasTarget("/en/brasil")).toBe("/en/brazil");
    expect(aliasTarget("/pt/ecuador")).toBe("/pt/equador");
    expect(aliasTarget("/en/ury")).toBe("/en/uruguay");
  });

  it("has a source group for every topic the data folder holds", () => {
    for (const path of ours) expect(topics, path).toContain(path.split("/")[1].replace(/\.json$/, ""));
  });

  it("names the office behind every source", () => {
    const unnamed = ours.flatMap((path) => {
      const data = readData(path, files[`../../data/${path}`]) as unknown as Record<string, Entry<unknown>[]>;
      return Object.values(data)
        .flat()
        .flatMap(sourcesOf)
        .filter((url) => !siteName(url));
    });
    expect(unnamed).toEqual([]);
  });

  it("labels every row in every language", () => {
    for (const lang of langs)
      for (const country of countries) {
        const { groups, checked } = countrySources(country, lang);
        expect(checked, `${lang} ${country}`).toMatch(/2026/);
        expect(groups.length, `${lang} ${country}`).toBeGreaterThan(2);
        for (const group of groups) {
          expect(group.rows.length, `${lang} ${country} ${group.key}`).toBeGreaterThan(0);
          for (const row of group.rows) {
            expect(row.label.trim(), `${lang} ${country} ${group.key}`).not.toBe("");
            expect(row.sites.length, `${lang} ${country} ${row.label}`).toBeGreaterThan(0);
          }
        }
      }
  });

  it("tells apart the links of one office", () => {
    for (const lang of langs)
      for (const country of countries)
        for (const group of countrySources(country, lang).groups)
          for (const row of group.rows)
            for (const site of row.sites) {
              if ("url" in site) continue;
              const texts = site.links.map((link) => link.text);
              expect(new Set(texts).size, `${lang} ${country} ${row.label} ${site.name}`).toBe(texts.length);
            }
  });

  it("lists the tools made for the country", () => {
    expect(countryTools("PE")).toEqual(expect.arrayContaining(["cts-calculator", "ruc", "vat-calculator", "ready-to-submit", "salary-calculator"]));
    expect(countryTools("BR")).not.toContain("vat-calculator");
    expect(countryTools("UY")).not.toContain("ready-to-submit");
    expect(countryTools("PE")).not.toContain("cpf");
    for (const country of countries)
      for (const id of countryTools(country)) {
        const tool = toolById(id);
        if (tool.countries) expect(tool.countries, `${country} ${id}`).toContain(country);
      }
  });

  it("opens shared tools on the country", () => {
    expect(countryFragment("salary-calculator", "UY")).toBe("#country=UY");
    expect(countryFragment("public-holidays", "PE")).toBe("#country=pe");
    expect(countryFragment("vat-calculator", "MX")).toBe("#country=mx");
    expect(countryFragment("aguinaldo-calculator", "PE")).toBe("");
    expect(countryFragment("cts-calculator", "PE")).toBe("");
  });

  it("keeps titles and descriptions within the search limits", () => {
    for (const lang of langs)
      for (const country of countries) {
        const copy = countryCopy[country][lang];
        expect(`${copy.title} · frikit`.length, `${lang} ${country}`).toBeLessThanOrEqual(titleLimit);
        expect(copy.lead.length, `${lang} ${country}`).toBeLessThanOrEqual(descriptionLimit);
        expect(copy.title.startsWith(`${countryHeadings[country][lang]}:`), `${lang} ${country}`).toBe(true);
      }
  });
});
