import { describe, expect, it } from "vitest";
import { allMessages } from "~/i18n/all.server";
import { categorySlug, langs } from "./paths";
import { findTool, groups, nextTools, toolOrder, tools } from "./registry";
import { categories, inputsOf, type ToolInfo } from "./types";

const toolModules = import.meta.glob<{ tool: ToolInfo }>("../tools/*/tool.ts", { eager: true });
const uiModules = Object.keys(import.meta.glob("../tools/*/ui.tsx"));

describe("registry", () => {
  it("keeps each tool in a folder named after its id, with a UI", () => {
    for (const [path, module] of Object.entries(toolModules)) {
      expect(path).toBe(`../tools/${module.tool.id}/tool.ts`);
      expect(uiModules).toContain(`../tools/${module.tool.id}/ui.tsx`);
    }
  });

  it("uses clean, unique slugs in every language", () => {
    for (const lang of langs) {
      const slugs = tools.map((tool) => tool.slug[lang]);
      const catSlugs = categories.map((category) => categorySlug(category, lang));
      expect(new Set(slugs).size).toBe(slugs.length);
      expect(new Set(catSlugs).size).toBe(catSlugs.length);
      for (const slug of slugs) {
        expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        expect(langs).not.toContain(slug);
        expect(catSlugs).not.toContain(slug);
      }
    }
  });

  it("has every tool's texts in every language", () => {
    for (const tool of tools) {
      for (const lang of langs) {
        const texts = allMessages[lang].tools[tool.id];
        expect(texts.name.trim()).not.toBe("");
        expect(texts.description.trim()).not.toBe("");
        expect(texts.description.length).toBeLessThanOrEqual(80);
        expect(texts.keywords.length).toBeGreaterThan(0);
      }
    }
  });

  it("has no texts for tools that do not exist", () => {
    for (const lang of langs) expect(Object.keys(allMessages[lang].tools).sort()).toEqual(tools.map((tool) => tool.id).sort());
  });

  it("finds tools by their slug in each language", () => {
    for (const tool of tools) {
      for (const lang of langs) expect(findTool(lang, tool.slug[lang])?.id).toBe(tool.id);
    }
    expect(findTool("es", "no-existe")).toBeUndefined();
  });

  it("places every tool in the catalog order", () => {
    for (const tool of tools) expect(toolOrder).toContain(tool.id);
  });

  it("groups every tool once", () => {
    const ids = groups.flatMap((group) => group.tools.map((tool) => tool.id));
    expect(ids.sort()).toEqual(tools.map((tool) => tool.id).sort());
  });

  it("offers only tools that open the file a tool gives", () => {
    for (const tool of tools) {
      const next = nextTools(tool);
      if (!tool.output) {
        expect(next).toEqual([]);
        continue;
      }
      expect(next.length).toBeLessThanOrEqual(6);
      for (const other of next) {
        expect(other.id).not.toBe(tool.id);
        expect(inputsOf(other.input)).toContain(tool.output);
      }
    }
  });

  it("reads one or several input kinds", () => {
    expect(inputsOf(undefined)).toEqual([]);
    expect(inputsOf("pdf")).toEqual(["pdf"]);
    expect(inputsOf(["audio", "video"])).toEqual(["audio", "video"]);
  });
});
