import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { categoryPopular, formatNames, formats, formatTools, popularTools, type Format } from "./formats";
import { hubCopy } from "./hub-copy/index.server";
import { categorySlugs, creditsPath, langs } from "./paths";
import { toolById, tools } from "./registry";
import { categories, inputsOf } from "./types";
import type { FileKind } from "./file-kinds";

const kindOf: Partial<Record<Format, FileKind>> = {
  jpg: "image",
  png: "image",
  webp: "image",
  heic: "image",
  mp4: "video",
  mp3: "audio",
};

describe("format pages", () => {
  it("use slugs that no tool, category or other page takes", () => {
    const taken = new Set<string>(["pt", "en", "tools.json", "llms.txt", "manifest.webmanifest"]);
    for (const lang of langs) {
      for (const tool of tools) taken.add(tool.slug[lang]);
      for (const slugs of Object.values(categorySlugs)) taken.add(slugs[lang]);
      taken.add(creditsPath(lang).split("/").pop() ?? "");
    }
    for (const format of formats) expect(taken.has(format), format).toBe(false);
  });

  it("list existing tools once each", () => {
    for (const format of formats) {
      const ids = formatTools[format];
      expect(new Set(ids).size, format).toBe(ids.length);
      for (const id of ids) expect(() => toolById(id)).not.toThrow();
    }
    expect(Object.keys(formatNames).sort()).toEqual([...formats].sort());
  });

  it("only list tools that open or make that kind of file", () => {
    for (const [format, kind] of Object.entries(kindOf) as [Format, FileKind][]) {
      for (const id of formatTools[format]) {
        const tool = toolById(id);
        expect(inputsOf(tool.input).includes(kind) || tool.output === kind, `${format}: ${id}`).toBe(true);
      }
    }
  });
});

describe("most used tools", () => {
  it("point to existing tools of the right category", () => {
    for (const id of popularTools) expect(() => toolById(id)).not.toThrow();
    for (const category of categories) {
      for (const id of categoryPopular[category]) expect(toolById(id).category, id).toBe(category);
    }
  });
});

describe("hub copy", () => {
  it("covers every format and category in every language within search limits", () => {
    for (const lang of langs) {
      const copy = hubCopy[lang];
      for (const format of formats) {
        const page = copy.formats[format];
        expect(`${page.title} · frikit`.length, `${lang} ${format} title`).toBeLessThanOrEqual(62);
        expect(page.description.length, `${lang} ${format} description`).toBeGreaterThanOrEqual(100);
        expect(page.description.length, `${lang} ${format} description`).toBeLessThanOrEqual(165);
        expect(page.h1.length).toBeGreaterThan(0);
        expect(page.lead.length).toBeGreaterThan(0);
        expect(page.faqs).toHaveLength(3);
      }
      for (const category of categories) {
        expect(`${copy.categories[category].title} · frikit`.length, `${lang} ${category}`).toBeLessThanOrEqual(62);
        expect(copy.categories[category].h1.length).toBeGreaterThan(0);
      }
    }
  });

  it("ships an OG image in public/og for every language, category, and format hub", () => {
    const ogDir = new URL("../../public/og/", import.meta.url);
    for (const lang of langs) {
      expect(existsSync(new URL(`${lang}.png`, ogDir)), `${lang}.png`).toBe(true);
      for (const category of categories) {
        expect(existsSync(new URL(`${lang}-${category}.png`, ogDir)), `${lang}-${category}.png`).toBe(true);
      }
      for (const format of formats) {
        expect(existsSync(new URL(`${lang}-${format}.png`, ogDir)), `${lang}-${format}.png`).toBe(true);
      }
    }
  });
});
