import { describe, expect, it } from "vitest";
import { allMessages } from "~/i18n/all.server";
import { landingHref, landings } from "./landings";
import { langs } from "./paths";
import { pages } from "./redirects";
import { descriptionLimit, metaDescription, titleLimit, toolTitle } from "./seo.server";
import { formatField, linkedHash, optionFields, optionsText, pagesField, readOptions, sizeField, startOptions } from "./tool-options";

describe("tool options in the link", () => {
  it("write and read a size limit", () => {
    expect(sizeField.write({ value: 2, unit: "MB", bytes: 2_000_000 }, "en")).toBe("2MB");
    expect(sizeField.read("500kb", "en")).toEqual({ value: 500, unit: "KB", bytes: 500_000 });
    expect(sizeField.read("1.5MB", "en")).toEqual({ value: 1.5, unit: "MB", bytes: 1_500_000 });
    expect(sizeField.read("2GB", "en")).toBeUndefined();
    expect(sizeField.read("0MB", "en")).toBeUndefined();
  });

  it("write and read pages and formats", () => {
    expect(pagesField.write("1 - 3, 5", "en")).toBe("1-3,5");
    expect(pagesField.read("1-3,5", "en")).toBe("1-3, 5");
    expect(pagesField.read("1;DROP", "en")).toBeUndefined();
    const format = formatField(["jpeg", "png"] as const);
    expect(format.write("jpeg", "en")).toBe("jpg");
    expect(format.read("JPG", "en")).toBe("jpeg");
    expect(format.read("gif", "en")).toBeUndefined();
  });

  it("ignore values a tool does not have", () => {
    expect(readOptions("pdf-compress", "#size=2MB&level=strong&quality=50")).toEqual({
      size: { value: 2, unit: "MB", bytes: 2_000_000 },
      level: "strong",
    });
    expect(readOptions("image-convert", "#format=bmp&quality=7")).toEqual({});
  });

  it("start from the plan, then the link, then the page", () => {
    const preset = { size: { value: 1, unit: "MB" as const, bytes: 1_000_000 } };
    expect(startOptions("pdf-compress", ["size"], { hash: "#size=3MB", preset }).size?.value).toBe(3);
    expect(startOptions("pdf-compress", ["size"], { hash: "", preset }).size?.value).toBe(1);
    expect(startOptions("pdf-compress", ["size"], { step: { size: { value: 500, unit: "KB", bytes: 500_000 } }, hash: "#size=3MB", preset }).size?.value).toBe(500);
    expect(startOptions("pdf-split", ["pages"], { step: { pages: "2-4" }, hash: "", preset: {} })).toEqual({ pages: "2-4" });
  });

  it("write only what differs from the page and keep the rest of the link", () => {
    const two = { size: { value: 2, unit: "MB" as const, bytes: 2_000_000 } };
    expect(linkedHash("pdf-compress", ["size"], "", two, {})).toBe("#size=2MB");
    expect(linkedHash("pdf-compress", ["size"], "#size=5MB", two, two)).toBe("");
    expect(linkedHash("pdf-compress", ["size"], "#plan=images-to-pdf,pdf-compress&size=1MB", two, {})).toBe("#plan=images-to-pdf,pdf-compress&size=2MB");
    expect(linkedHash("pdf-compress", ["level"], "#size=2MB", { level: "strong" }, {})).toBe("#size=2MB&level=strong");
    expect(linkedHash("pdf-compress", ["level"], "#size=2MB&level=strong", {}, {})).toBe("#size=2MB");
    expect(linkedHash("image-convert", ["format", "quality"], "", { format: "png", quality: 90 }, { format: "jpeg", quality: 90 })).toBe("#format=png");
    expect(linkedHash("image-convert", ["format", "quality"], "#format=png", { format: "jpeg", quality: 60 }, { format: "jpeg", quality: 90 })).toBe("#quality=60");
  });
});

describe("pages for searches with a clear intent", () => {
  const presets = landings.filter((landing) => landing.preset);

  it("open their tool with an option that survives the link", () => {
    expect(presets.length).toBeGreaterThanOrEqual(8);
    for (const landing of presets) {
      const id = landing.tool as keyof typeof optionFields;
      expect(optionFields[id], landing.id).toBeDefined();
      const text = optionsText(id, landing.preset as never);
      expect(text, landing.id).not.toBe("");
      expect(optionsText(id, readOptions(id, `#${text}`)), landing.id).toBe(text);
    }
  });

  it("have their own address in every language", () => {
    for (const lang of langs) {
      const slugs = landings.map((landing) => landing.slug[lang]);
      expect(new Set(slugs).size).toBe(slugs.length);
      for (const landing of landings) expect(pages.has(landingHref(landing, lang)), `${lang} ${landing.id}`).toBe(true);
    }
  });

  it("have their own title, description and questions in every language", () => {
    for (const lang of langs) {
      const names = new Set<string>();
      for (const landing of landings) {
        const texts = allMessages[lang].landings[landing.id];
        const where = `${lang} ${landing.id}`;
        expect(texts, where).toBeDefined();
        names.add(texts.name);
        expect(texts.name.trim(), where).not.toBe("");
        expect(toolTitle(lang, texts.name).length, where).toBeLessThanOrEqual(titleLimit);
        expect(metaDescription(lang, texts.description).length, where).toBeLessThanOrEqual(descriptionLimit);
        expect(texts.keywords.length, where).toBeGreaterThanOrEqual(3);
        if (!landing.preset) continue;
        expect(texts.faqs.length, where).toBeGreaterThanOrEqual(2);
        expect(texts.faqs.length, where).toBeLessThanOrEqual(3);
        for (const item of texts.faqs) {
          expect(item.question.trim().endsWith("?"), `${where}: ${item.question}`).toBe(true);
          if (lang === "es") expect(item.question.startsWith("¿"), `${where}: ${item.question}`).toBe(true);
          expect(item.answer.length, `${where}: ${item.question}`).toBeGreaterThan(20);
          expect(item.answer.length, `${where}: ${item.question}`).toBeLessThanOrEqual(320);
        }
      }
      expect(names.size, lang).toBe(landings.length);
      expect(Object.keys(allMessages[lang].landings).sort(), lang).toEqual(landings.map((landing) => landing.id).sort());
    }
  });
});
