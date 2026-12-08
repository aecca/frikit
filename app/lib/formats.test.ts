import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { photoPixels, presetSize } from "~/tools/id-photo/logic";
import { procedures } from "~/tools/ready-to-submit/procedures";
import { vat } from "~/tools/vat-calculator/logic";
import { categoryPopular, formatNames, formats, formatTools, popularTools, type Format } from "./formats";
import { hubCopy, keywordCopy } from "./hub-copy/index.server";
import type { KeywordCopy } from "./hub-copy/types";
import { keywordAlternates, keywordLinks, keywordPages, keywords, keywordTools, type Keyword } from "./keywords";
import { categorySlugs, langs, sitePageSlugs, type Lang, type Localized } from "./paths";
import { toolById, toolHref, tools } from "./registry";
import { descriptionLimit, titleLimit } from "./seo.server";
import { shortcutTopics, topics, type Topic } from "./topics";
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

function copyOf(lang: Lang, keyword: Keyword): KeywordCopy {
  const copy = keywordCopy(lang, keyword);
  if (!copy) throw new Error(`No ${lang} copy for ${keyword}`);
  return copy;
}

describe("format and topic pages", () => {
  const topicKeys = Object.keys(topics) as Topic[];

  it("use slugs that no tool, category or other page takes", () => {
    const taken = new Set<string>(["pt", "en", "es", "tools.json", "llms.txt", "manifest.webmanifest", "_redirects"]);
    for (const lang of langs) {
      for (const tool of tools) taken.add(tool.slug[lang]);
      for (const slugs of Object.values(categorySlugs)) taken.add(slugs[lang]);
      for (const slugs of Object.values(sitePageSlugs)) taken.add(slugs[lang]);
    }
    for (const lang of langs) {
      const slugs = [...keywordPages(lang).map((page) => page.slug), ...shortcutTopics];
      for (const slug of slugs) {
        expect(taken.has(slug), `${lang} ${slug}`).toBe(false);
        expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      }
      expect(new Set(slugs).size, lang).toBe(slugs.length);
    }
  });

  it("exist in Spanish and send the other languages to their first tool", () => {
    for (const keyword of keywords) expect(keywordAlternates(keyword).es, keyword).toBeDefined();
    expect(keywordAlternates("sunedu-photo")).toEqual({ es: "/foto-sunedu" });
    expect(keywordAlternates("us-visa-photo")).toEqual({ es: "/foto-visa-americana", pt: "/pt/foto-visto-americano", en: "/en/us-visa-photo" });
    expect(keywordLinks("peru-igv")).toEqual({ es: "/igv-peru", pt: toolHref(toolById("vat-calculator"), "pt"), en: "/en/igv-peru" });
    expect(keywordLinks("jpg")).toEqual({ es: "/jpg", pt: "/pt/jpg", en: "/en/jpg" });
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
      for (const { keyword } of keywordPages(lang)) {
        const page = copyOf(lang, keyword);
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
      for (const { keyword } of keywordPages(lang)) {
        expect(existsSync(new URL(`${lang}-${keyword}.png`, ogDir)), `${lang}-${keyword}.png`).toBe(true);
      }
    }
  });

  it("states the same rates and sizes the tools use", () => {
    const sunedu = procedures["pe-sunedu-foto"].photo!;
    const visa = procedures["us-visa-foto"].photo!;
    const side = (pixels?: number) => `${pixels} × ${pixels}`;
    const percent: Localized<(rate: number) => string> = { es: (rate) => `${rate} %`, pt: (rate) => `${rate}%`, en: (rate) => `${rate}%` };
    const range: Localized<(low: string, high: string) => string> = {
      es: (low, high) => `de ${low} a ${high}`,
      pt: (low, high) => `de ${low} a ${high}`,
      en: (low, high) => `from ${low} to ${high}`,
    };
    const facts: Partial<Record<Keyword, (lang: Lang) => string[]>> = {
      "peru-igv": (lang) => [percent[lang](vat.pe.rate)],
      "mexico-iva": (lang) => [percent[lang](vat.mx.rate)],
      "sunedu-photo": (lang) => [
        `${sunedu.width} × ${sunedu.height} px`,
        `${sunedu.dpi} dpi`,
        `${range[lang](String(sunedu.min?.value), String(sunedu.max.value))} ${sunedu.max.unit}`,
      ],
      "us-visa-photo": (lang) => [
        `${range[lang](side(visa.shortest), side(visa.longest))} px`,
        `${visa.max.value} ${visa.max.unit}`,
        `${visa.compression}:1`,
      ],
    };
    expect(photoPixels(presetSize("2x2in"))).toEqual({ width: visa.shortest, height: visa.shortest });
    for (const lang of langs) {
      for (const { keyword } of keywordPages(lang)) {
        const page = copyOf(lang, keyword);
        const text = [page.title, page.description, page.lead, ...page.faqs.flatMap((faq) => [faq.question, faq.answer])].join(" ");
        for (const fact of facts[keyword]?.(lang) ?? []) expect(text, `${lang} ${keyword}`).toContain(fact);
      }
    }
  });
});
