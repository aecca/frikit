import { describe, expect, it } from "vitest";
import { catalog, findTool, nextTools, toolOrder, tools } from "./catalog.server";
import { langs } from "./paths";
import { inputsOf, type ToolInfo } from "./types";

const toolModules = import.meta.glob<{ tool: ToolInfo }>("../tools/*/tool.ts", { eager: true });
const uiModules = Object.keys(import.meta.glob("../tools/*/ui.tsx"));

describe("catalog", () => {
  it("keeps each tool in a folder named after its id, with a UI", () => {
    for (const [path, module] of Object.entries(toolModules)) {
      expect(path).toBe(`../tools/${module.tool.id}/tool.ts`);
      expect(uiModules).toContain(`../tools/${module.tool.id}/ui.tsx`);
    }
  });

  it("uses clean, unique slugs in every language", () => {
    for (const lang of langs) {
      const slugs = tools.map((tool) => tool.slug[lang]);
      expect(new Set(slugs).size).toBe(slugs.length);
      for (const slug of slugs) {
        expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        expect(langs).not.toContain(slug);
      }
    }
  });

  it("has every text in every language", () => {
    for (const tool of tools) {
      for (const lang of langs) {
        expect(tool.name[lang].trim()).not.toBe("");
        expect(tool.description[lang].trim()).not.toBe("");
        expect(tool.description[lang].length).toBeLessThanOrEqual(80);
        expect(tool.keywords[lang].length).toBeGreaterThan(0);
      }
    }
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

  it("lists every tool once on each home", () => {
    for (const lang of langs) {
      const ids = catalog(lang).flatMap((group) => group.tools.map((tool) => tool.id));
      expect(ids.sort()).toEqual(tools.map((tool) => tool.id).sort());
    }
  });

  it("offers only tools that open the file a tool gives", () => {
    for (const tool of tools) {
      const next = nextTools(tool, "es");
      if (!tool.output) {
        expect(next).toEqual([]);
        continue;
      }
      expect(next.length).toBeLessThanOrEqual(6);
      for (const card of next) {
        const other = tools.find((candidate) => candidate.id === card.id);
        expect(other?.id).not.toBe(tool.id);
        expect(inputsOf(other?.input)).toContain(tool.output);
      }
    }
  });

  it("reads one or several input kinds", () => {
    expect(inputsOf(undefined)).toEqual([]);
    expect(inputsOf("pdf")).toEqual(["pdf"]);
    expect(inputsOf(["audio", "video"])).toEqual(["audio", "video"]);
  });
});
