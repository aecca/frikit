import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import config from "../../react-router.config";
import { toolAliases } from "./aliases";
import { langs, localPath } from "./paths";
import {
  aliasSources,
  aliasTarget,
  dynamicLimit,
  dynamicRedirects,
  pages,
  redirects,
  redirectsFile,
  staticLimit,
} from "./redirects";
import { toolById, toolHref, tools } from "./registry";
import type { ToolId } from "./types";

const prerendered = new Set(config.prerender);
const publicFolders = readdirSync(new URL("../../public/", import.meta.url));
const reservedSegments = new Set([...publicFolders, "assets", "pdfjs", "pt", "en"]);
const slugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function resolve(path: string) {
  return pages.has(path) ? path : redirects.find((redirect) => redirect.from === path)?.to;
}

describe("redirects", () => {
  it("never shadow a real page, file or folder", () => {
    for (const { from } of redirects) {
      expect(prerendered.has(from), from).toBe(false);
      expect(pages.has(from), from).toBe(false);
      const segments = from.split("/").filter(Boolean);
      const local = segments[0] === "pt" || segments[0] === "en" ? segments.slice(1) : segments;
      if (local.length > 0) expect(reservedSegments.has(local[0]), from).toBe(false);
      if (from !== "/es") expect(from.startsWith("/es/") || segments[0] === "es", from).toBe(false);
    }
  });

  it("go straight to a real page", () => {
    for (const { from, to } of redirects) {
      expect(pages.has(to), `${from} -> ${to}`).toBe(true);
      expect(prerendered.has(to), to).toBe(true);
    }
  });

  it("have one rule per address and each address means one page", () => {
    expect(new Set(redirects.map((redirect) => redirect.from)).size).toBe(redirects.length);
    const pageOf = new Map<string, string>();
    for (const { from, page } of aliasSources()) {
      expect(pageOf.get(from) ?? page, from).toBe(page);
      pageOf.set(from, page);
    }
  });

  it("fit within the static host limits", () => {
    expect(redirects.length).toBeLessThanOrEqual(staticLimit);
    expect(dynamicRedirects.length).toBeLessThanOrEqual(dynamicLimit);
    const lines = redirectsFile().trimEnd().split("\n");
    expect(lines).toHaveLength(redirects.length + dynamicRedirects.length);
    for (const line of lines) {
      expect(line.length).toBeLessThanOrEqual(1000);
      expect(line).toMatch(/^\/\S* \/\S* 301$/);
    }
    expect(lines.at(-1)).toBe("/es/* /:splat 301");
  });

  it("send every tool slug from any language to the right page", () => {
    for (const tool of tools) {
      for (const lang of langs) {
        const root = resolve(localPath("es", tool.slug[lang]));
        expect([toolHref(tool, "es"), toolHref(tool, lang)], `/${tool.slug[lang]}`).toContain(root);
        for (const prefix of langs.filter((other) => other !== "es")) {
          expect(resolve(localPath(prefix, tool.slug[lang])), `${prefix} ${tool.slug[lang]}`).toBe(toolHref(tool, prefix));
        }
      }
    }
  });

  it("send hand-written variants to their tool", () => {
    for (const [id, aliases] of Object.entries(toolAliases)) {
      const tool = toolById(id as ToolId);
      for (const lang of langs) {
        for (const alias of aliases[lang] ?? []) {
          expect(alias, alias).toMatch(slugPattern);
          expect(alias, `${id} ${lang}`).not.toBe(tool.slug[lang]);
          expect([toolHref(tool, "es"), toolHref(tool, lang)], alias).toContain(resolve(localPath("es", alias)));
          if (lang !== "es") expect(aliasTarget(localPath(lang, alias)), alias).toBe(toolHref(tool, lang));
        }
      }
    }
  });

  it("send the Excel searches to the page for accountants", () => {
    expect(resolve("/facturas-xml-a-excel")).toBe("/facturas-xml-a-excel");
    expect(resolve("/xml-a-excel")).toBe("/facturas-xml-a-excel");
    expect(resolve("/cfdi-a-excel")).toBe("/facturas-xml-a-excel");
    expect(resolve("/xml-to-excel")).toBe("/en/invoice-xml-to-excel");
    expect(resolve("/en/facturas-xml-a-excel")).toBe("/en/invoice-xml-to-excel");
    expect(aliasTarget("/pt/xml-para-excel")).toBe("/pt/faturas-xml-para-excel");
    expect(prerendered.has("/en/invoice-xml-to-excel")).toBe(true);
  });

  it("cover the examples people type", () => {
    expect(resolve("/uuid-generator")).toBe("/en/uuid-generator");
    expect(resolve("/gerador-de-uuid")).toBe("/pt/gerador-de-uuid");
    expect(resolve("/en/generador-de-uuid")).toBe("/en/uuid-generator");
    expect(resolve("/pt/uuid-generator")).toBe("/pt/gerador-de-uuid");
    expect(resolve("/generador-uuid")).toBe("/generador-de-uuid");
    expect(resolve("/unir-pdfs")).toBe("/unir-pdf");
    expect(resolve("/combine-pdf")).toBe("/en/merge-pdf");
    expect(resolve("/compactar-pdf")).toBe("/pt/comprimir-pdf");
    expect(resolve("/uuid")).toBe("/generador-de-uuid");
    expect(resolve("/pt/uuid")).toBe("/pt/gerador-de-uuid");
    expect(resolve("/en/uuid")).toBe("/en/uuid-generator");
    expect(resolve("/images")).toBe("/en/images");
    expect(resolve("/pt/imagenes")).toBe("/pt/imagens");
    expect(resolve("/credits")).toBe("/en/credits");
    expect(resolve("/es")).toBe("/");
  });
});

describe("alias fallback in the browser", () => {
  it("resolves what the static rules resolve", () => {
    for (const { from, to } of redirects) expect(aliasTarget(from), from).toBe(to);
  });

  it("sends variants under a language prefix to that language", () => {
    expect(resolve("/pt/compactar-pdf")).toBeUndefined();
    expect(aliasTarget("/pt/compactar-pdf")).toBe("/pt/comprimir-pdf");
    expect(aliasTarget("/en/combine-pdf")).toBe("/en/merge-pdf");
  });

  it("drops the /es prefix, case, accents and trailing slashes", () => {
    expect(aliasTarget("/es/generador-de-uuid")).toBe("/generador-de-uuid");
    expect(aliasTarget("/es/uuid-generator")).toBe("/en/uuid-generator");
    expect(aliasTarget("/es/")).toBe("/");
    expect(aliasTarget("/Generador-de-UUID/")).toBe("/generador-de-uuid");
    expect(aliasTarget("/generador-de-contrase%C3%B1as")).toBe("/generador-de-contrasenas");
    expect(aliasTarget("/EN/Merge_PDF")).toBe("/en/merge-pdf");
  });

  it("leaves real pages and unknown addresses alone", () => {
    expect(aliasTarget("/generador-de-uuid")).toBeUndefined();
    expect(aliasTarget("/en/uuid-generator")).toBeUndefined();
    expect(aliasTarget("/no-existe")).toBeUndefined();
    expect(aliasTarget("/en/nope/deeper")).toBeUndefined();
    expect(aliasTarget("/%E0%A4%A")).toBeUndefined();
  });
});
