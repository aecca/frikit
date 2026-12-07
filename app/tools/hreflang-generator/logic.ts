import { type Hreflang, readHreflang, xDefault } from "~/lib/hreflang";
import type { Lang } from "~/lib/paths";

export type Row = { code: string; url: string };

export type Alternate = { code: string; url: string };

export type UrlCheck = { ok: true; url: string } | { ok: false; problem: "empty" | "invalid" };

export type RowCheck = { blank: boolean; code: Hreflang; url: UrlCheck; duplicate: boolean };

export type Outputs = { html: string; sitemap: string; header: string };

function parseUrl(text: string) {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

export function checkUrl(text: string): UrlCheck {
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, problem: "empty" };
  const url = parseUrl(trimmed);
  if (url && (url.protocol === "https:" || url.protocol === "http:")) return { ok: true, url: url.href };
  return { ok: false, problem: "invalid" };
}

export function checkRows(rows: Row[]): RowCheck[] {
  const seen = new Set<string>();
  return rows.map((row) => {
    const code = readHreflang(row.code);
    const key = code.valid ? code.code.toLowerCase() : "";
    const duplicate = seen.has(key);
    if (key) seen.add(key);
    return { blank: !row.code.trim() && !row.url.trim(), code, url: checkUrl(row.url), duplicate };
  });
}

export function alternateOf({ code, url, duplicate }: RowCheck): Alternate | null {
  return code.valid && url.ok && !duplicate ? { code: code.code, url: url.url } : null;
}

export function alternatesOf(checks: RowCheck[]) {
  const alternates = checks.flatMap((check) => alternateOf(check) ?? []);
  return [...alternates.filter((item) => item.code !== xDefault), ...alternates.filter((item) => item.code === xDefault)];
}

function escape(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function htmlTags(alternates: Alternate[]) {
  return alternates.map(({ code, url }) => `<link rel="alternate" hreflang="${code}" href="${escape(url)}" />`).join("\n");
}

export function sitemapXml(alternates: Alternate[]) {
  const links = alternates.map(({ code, url }) => `    <xhtml:link rel="alternate" hreflang="${code}" href="${escape(url)}" />`);
  const pages = [...new Set(alternates.map((alternate) => alternate.url))].map((url) =>
    ["  <url>", `    <loc>${escape(url)}</loc>`, ...links, "  </url>"].join("\n"),
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...pages,
    "</urlset>",
  ].join("\n");
}

export function linkHeader(alternates: Alternate[]) {
  return `Link: ${alternates.map(({ code, url }) => `<${url}>; rel="alternate"; hreflang="${code}"`).join(", ")}`;
}

export function outputsOf(alternates: Alternate[]): Outputs | null {
  if (alternates.length === 0) return null;
  return { html: htmlTags(alternates), sitemap: sitemapXml(alternates), header: linkHeader(alternates) };
}

export function displayName(code: string, lang: Lang, type: "language" | "region") {
  try {
    return new Intl.DisplayNames([lang], { type, languageDisplay: "standard" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function codeName(code: string, lang: Lang) {
  const name = displayName(code, lang, "language");
  return name.charAt(0).toLocaleUpperCase(lang) + name.slice(1);
}
