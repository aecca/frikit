import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pageTools, textTools } from "~/lib/extension-channel";
import { isToolId, toolById } from "~/lib/registry";
import { inputsOf } from "~/lib/types";
import { actionFor, actions, menuItems, type Source } from "./menus";

const langs = ["es", "pt", "en"];

const messages = langs.map((lang) => ({
  lang,
  texts: JSON.parse(readFileSync(new URL(`./_locales/${lang}/messages.json`, import.meta.url), "utf8")) as Record<string, { message: string }>,
}));

const fileSources: Partial<Record<Source, string>> = { image: "image", video: "video", audio: "audio", pdf: "pdf" };

const toolsFor = (source: Source) => actions.filter((action) => action.source === source).map((action) => action.tool);

describe("extension menus", () => {
  it("sends each file only to tools that take its kind", () => {
    for (const action of actions) {
      if (action.tool === "home") continue;
      expect(isToolId(action.tool)).toBe(true);
      const kind = fileSources[action.source];
      if (kind) expect(inputsOf(toolById(action.tool).input)).toContain(kind);
    }
  });

  it("ends each file menu with another tool", () => {
    for (const source of ["image", "pdf", "video", "audio"] as const) {
      const tools = toolsFor(source);
      expect(tools.length).toBeGreaterThanOrEqual(3);
      expect(tools.at(-1)).toBe("home");
      expect(tools.slice(0, -1)).not.toContain("home");
    }
    expect(toolsFor("file")).toEqual(["home"]);
  });

  it("sends text and the page address only to the tools that read them", () => {
    expect(toolsFor("text")).toEqual([...textTools]);
    expect(toolsFor("page")).toEqual([...pageTools]);
  });

  it("builds items with unique ids that lead back to their action", () => {
    const items = menuItems((name) => name);
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    for (const item of items) {
      if (item.type === "separator") expect(item.id).toMatch(/:line$/);
      else expect(actionFor(item.id)?.title).toBe(item.title);
    }
    expect(items.filter((item) => item.type === "separator").map((item) => item.id)).toEqual(["image:line", "pdf:line", "video:line", "audio:line"]);
  });

  it("shows link actions only on links to files frikit opens", () => {
    const items = menuItems((name) => name);
    const pdf = items.find((item) => item.id === "pdf:pdf-compress");
    const other = items.find((item) => item.id === "file:home");
    expect(pdf?.contexts).toEqual(["link"]);
    expect(pdf?.targetUrlPatterns).toEqual(["*://*/*.pdf", "*://*/*.pdf?*", "*://*/*.PDF", "*://*/*.PDF?*"]);
    expect(other?.targetUrlPatterns).toEqual(expect.arrayContaining(["*://*/*.docx", "*://*/*.mp4?*", "*://*/*.JPG"]));
    expect(other?.targetUrlPatterns?.some((pattern) => pattern.toLowerCase().includes(".pdf"))).toBe(false);
    expect(items.find((item) => item.id === "page:seo-preview")?.documentUrlPatterns).toEqual(["https://*/*", "http://*/*"]);
  });

  it("has the same short texts in every language", () => {
    const keys = [...new Set(["description", "lang", "file", ...actions.map((action) => action.title)])].sort();
    for (const { lang, texts } of messages) {
      expect(Object.keys(texts).sort()).toEqual(keys);
      expect(texts.lang.message).toBe(lang);
      expect(texts.description.message.length).toBeLessThanOrEqual(132);
      for (const action of actions) expect(texts[action.title].message.length).toBeLessThanOrEqual(24);
    }
  });
});
