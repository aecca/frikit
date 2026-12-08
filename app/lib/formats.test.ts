import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { categoryPopular, formatNames, formats, formatTools, popularTools, type Format } from "./formats";
import { hubCopy, keywordCopy } from "./hub-copy/index.server";
import { keywords, keywordTools } from "./keywords";
import { categorySlugs, langs, sitePageSlugs } from "./paths";
import { toolById, tools } from "./registry";
import { descriptionLimit, titleLimit } from "./seo.server";
import { topics, type Topic } from "./topics";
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

describe("format and topic pages", () => {
  const topicKeys = Object.keys(topics) as Topic[];

  it("use slugs that no tool, category or other page takes", () => {
    const taken = new Set<string>(["pt", "en", "es", "tools.json", "llms.txt", "manifest.webmanifest", "_redirects"]);
    for (const lang of langs) {
      for (const tool of tools) taken.add(tool.slug[lang]);
      for (const slugs of Object.values(categorySlugs)) taken.add(slugs[lang]);
      for (const slugs of Object.values(sitePageSlugs)) taken.add(slugs[lang]);
    }
    for (const key of [...formats, ...topicKeys]) {
      expect(taken.has(key), key).toBe(false);
      expect(key).toMatch(/^[a-z0-9]+$/);
    }
    expect(new Set([...formats, ...topicKeys]).size).toBe(formats.length + topicKeys.length);
  });

  it("list existing tools once each", () => {
    for (const keyword of keywords) {
      const ids = keywordTools(keyword);
      expect(new Set(ids).size, keyword).toBe(ids.length);
      for (const id of ids) expect(() => toolById(id)).not.toThrow();
    }
    for (const topic of topicKeys) {
      const ids = topics[topic].tools;
      expect(ids.length, topic).toBeGreaterThan(0);
      expect(new Set(ids).size, topic).toBe(ids.length);
      for (const id of ids) expect(() => toolById(id)).not.toThrow();
    }
    expect(Object.keys(formatNames).sort()).toEqual([...formats].sort());
  });

  it("become pages only with three tools or more", () => {
    for (const topic of topicKeys) {
      expect(keywords.some((keyword) => keyword === topic), topic).toBe(topics[topic].tools.length >= 3);
    }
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
  it("covers every format, topic and category in every language within search limits", () => {
    for (const lang of langs) {
      const copy = hubCopy[lang];
      for (const keyword of keywords) {
        const page = keywordCopy(lang, keyword);
        expect(`${page.title} · frikit`.length, `${lang} ${keyword} title`).toBeLessThanOrEqual(titleLimit);
        expect(page.description.length, `${lang} ${keyword} description`).toBeGreaterThanOrEqual(100);
        expect(page.description.length, `${lang} ${keyword} description`).toBeLessThanOrEqual(descriptionLimit);
        expect(page.h1.length).toBeGreaterThan(0);
        expect(page.lead.length).toBeGreaterThan(0);
        expect(page.faqs).toHaveLength(3);
      }
      for (const category of categories) {
        expect(`${copy.categories[category].title} · frikit`.length, `${lang} ${category}`).toBeLessThanOrEqual(titleLimit);
        expect(copy.categories[category].h1.length).toBeGreaterThan(0);
      }
    }
  });

  it("ships an OG image in public/og for every language, category, format and topic hub", () => {
    const ogDir = new URL("../../public/og/", import.meta.url);
    for (const lang of langs) {
      expect(existsSync(new URL(`${lang}.png`, ogDir)), `${lang}.png`).toBe(true);
      for (const category of categories) {
        expect(existsSync(new URL(`${lang}-${category}.png`, ogDir)), `${lang}-${category}.png`).toBe(true);
      }
      for (const keyword of keywords) {
        expect(existsSync(new URL(`${lang}-${keyword}.png`, ogDir)), `${lang}-${keyword}.png`).toBe(true);
      }
    }
  });
});
