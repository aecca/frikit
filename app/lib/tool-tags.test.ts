import { describe, expect, it } from "vitest";
import { allMessages } from "~/i18n/all.server";
import { countries } from "./country";
import { countryTools } from "./country-pages.server";
import { landingHref, landings, type LandingId } from "./landings";
import { pagePaths } from "./pages";
import { type Lang, langs } from "./paths";
import { toolById, toolHref, tools } from "./registry";
import { tagKeywords, toolTags } from "./tool-tags";
import type { ToolInfo } from "./types";

function tagsOf(tool: ToolInfo, lang: Lang, landing?: LandingId) {
  const shown = countries.filter((country) => countryTools(country).includes(tool.id));
  return toolTags({ tool, lang, messages: allMessages[lang], countries: shown, landing });
}

const pages = [
  ...tools.map((tool) => ({ tool, landing: undefined, path: (lang: Lang) => toolHref(tool, lang) })),
  ...landings.map((landing) => ({ tool: toolById(landing.tool), landing: landing.id, path: (lang: Lang) => landingHref(landing, lang) })),
];

describe("tool tags", () => {
  it("point only to pages that exist, never to the page itself and never twice", () => {
    for (const lang of langs) {
      const known = new Set(pagePaths(lang));
      for (const page of pages) {
        const tags = tagsOf(page.tool, lang, page.landing);
        expect(tags.length).toBeGreaterThan(0);
        expect(new Set(tags.map((tag) => tag.to)).size).toBe(tags.length);
        for (const tag of tags) {
          expect(known.has(tag.to), `${page.path(lang)} → ${tag.to}`).toBe(true);
          expect(tag.to).not.toBe(page.path(lang));
        }
      }
    }
  });

  it("link every preset page from its tool and back", () => {
    for (const lang of langs)
      for (const landing of landings) {
        const tool = toolById(landing.tool);
        expect(tagsOf(tool, lang).map((tag) => tag.to)).toContain(landingHref(landing, lang));
        expect(tagsOf(tool, lang, landing.id).map((tag) => tag.to)).toContain(toolHref(tool, lang));
      }
  });

  it("tag each tool with its countries and topics", () => {
    expect(tagsOf(toolById("cts-calculator"), "es").filter((tag) => tag.flag).map((tag) => tag.to)).toEqual(["/peru"]);
    expect(tagsOf(toolById("vat-calculator"), "es").map((tag) => tag.to)).toEqual(
      expect.arrayContaining(["/calculadoras", "/igv-peru", "/iva-mexico", "/peru", "/mexico"]),
    );
    expect(tagsOf(toolById("remove-background"), "en").map((tag) => tag.name)).toEqual(expect.arrayContaining(["JPG", "PNG", "US visa photo"]));
  });

  it("adds the tags to the keywords once and leaves the presets out", () => {
    expect(tagKeywords(["achicar pdf", "pdf"], tagsOf(toolById("pdf-compress"), "es"))).toEqual(["achicar pdf", "pdf"]);
  });
});
