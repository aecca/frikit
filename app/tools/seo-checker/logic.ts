import { readHreflang, xDefault } from "~/lib/hreflang";
import { formatJson, type JsonError } from "~/lib/json";
import type { Heading, Image, Link, RawPage } from "./page";
import { textWidth } from "./width";

export type Severity = "error" | "warning" | "ok" | "info";

export const topics = ["indexing", "title", "description", "headings", "canonical", "social", "structured", "languages", "images", "links", "mobile"] as const;

export type Topic = (typeof topics)[number];

export const topicOf = {
  robotsNoindex: "indexing",
  robotsNofollow: "indexing",
  robotsGood: "indexing",
  titleMissing: "title",
  titleMany: "title",
  titleShort: "title",
  titleLong: "title",
  titleGood: "title",
  descriptionMissing: "description",
  descriptionMany: "description",
  descriptionShort: "description",
  descriptionLong: "description",
  descriptionGood: "description",
  h1Missing: "headings",
  h1Empty: "headings",
  h1Many: "headings",
  h1Good: "headings",
  headingSkip: "headings",
  headingsGood: "headings",
  canonicalMissing: "canonical",
  canonicalMany: "canonical",
  canonicalRelative: "canonical",
  canonicalOther: "canonical",
  canonicalGood: "canonical",
  openGraphMissing: "social",
  openGraphPartial: "social",
  openGraphGood: "social",
  twitterMissing: "social",
  twitterGood: "social",
  jsonLdNone: "structured",
  jsonLdInvalid: "structured",
  jsonLdGood: "structured",
  langMissing: "languages",
  langGood: "languages",
  hreflangNone: "languages",
  hreflangInvalid: "languages",
  hreflangLookalike: "languages",
  hreflangRelative: "languages",
  hreflangNoSelf: "languages",
  hreflangNoDefault: "languages",
  hreflangGood: "languages",
  imagesNone: "images",
  imagesNoAlt: "images",
  imagesGood: "images",
  linksNone: "links",
  links: "links",
  viewportMissing: "mobile",
  viewportGood: "mobile",
} satisfies Record<string, Topic>;

export type FindingId = keyof typeof topicOf;

export type Finding = {
  id: FindingId;
  severity: Severity;
  count?: number;
  total?: number;
  chars?: number;
  pixels?: number;
  text?: string;
  other?: string;
  items?: string[];
  examples?: string[];
  json?: JsonError;
};

export type FindingFormat = { number: (value: number) => string; list: (items: string[]) => string; json: (error: JsonError) => string };

export const lengths = { titleShort: 20, titlePixels: 580, descriptionShort: 70, descriptionPixels: 920 };

const order: Record<Severity, number> = { error: 0, warning: 1, ok: 2, info: 3 };
const openGraphTags = ["og:title", "og:description", "og:image", "og:url"];
const maxExamples = 5;

export function webUrl(text: string | undefined) {
  try {
    const url = new URL(text ?? "");
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

function resolve(href: string, base: URL | null) {
  try {
    return new URL(href, base ?? undefined);
  } catch {
    return null;
  }
}

function contents(page: RawPage, name: string) {
  return page.metas.filter((meta) => meta.name === name && meta.content).map((meta) => meta.content);
}

function robotsFindings(page: RawPage): Finding[] {
  const directives = page.metas
    .filter((meta) => meta.name === "robots" || meta.name === "googlebot")
    .flatMap((meta) => meta.content.toLowerCase().split(/[\s,]+/));
  const findings: Finding[] = [];
  if (directives.includes("noindex") || directives.includes("none")) findings.push({ id: "robotsNoindex", severity: "error" });
  if (directives.includes("nofollow") || directives.includes("none")) findings.push({ id: "robotsNofollow", severity: "warning" });
  return findings.length > 0 ? findings : [{ id: "robotsGood", severity: "ok" }];
}

function sized(text: string, size: number) {
  return { text, chars: [...text].length, pixels: textWidth(text, size) };
}

function titleFindings(page: RawPage): Finding[] {
  const titles = page.titles.filter(Boolean);
  if (titles.length === 0) return [{ id: "titleMissing", severity: "error" }];
  const many: Finding[] = titles.length > 1 ? [{ id: "titleMany", severity: "warning", count: titles.length }] : [];
  const title = sized(titles[0], 20);
  if (title.pixels > lengths.titlePixels) return [...many, { id: "titleLong", severity: "warning", ...title }];
  if (title.chars < lengths.titleShort) return [...many, { id: "titleShort", severity: "warning", ...title }];
  return [...many, { id: "titleGood", severity: "ok", ...title }];
}

function descriptionFindings(page: RawPage): Finding[] {
  const found = contents(page, "description");
  if (found.length === 0) return [{ id: "descriptionMissing", severity: "warning" }];
  const many: Finding[] = found.length > 1 ? [{ id: "descriptionMany", severity: "warning", count: found.length }] : [];
  const description = sized(found[0], 14);
  if (description.pixels > lengths.descriptionPixels) return [...many, { id: "descriptionLong", severity: "warning", ...description }];
  if (description.chars < lengths.descriptionShort) return [...many, { id: "descriptionShort", severity: "warning", ...description }];
  return [...many, { id: "descriptionGood", severity: "ok", ...description }];
}

function firstSkip(headings: Heading[]) {
  let previous = 0;
  for (const { level } of headings) {
    if (previous > 0 && level > previous + 1) return { from: previous, to: level };
    previous = level;
  }
  return null;
}

function h1Finding(headings: Heading[]): Finding {
  const h1 = headings.filter((heading) => heading.level === 1);
  if (h1.length === 0) return { id: "h1Missing", severity: "warning" };
  if (h1.length > 1) return { id: "h1Many", severity: "warning", count: h1.length, examples: h1.slice(0, maxExamples).map((heading) => heading.text) };
  if (!h1[0].text) return { id: "h1Empty", severity: "warning" };
  return { id: "h1Good", severity: "ok", text: h1[0].text };
}

function headingFindings(page: RawPage): Finding[] {
  const skip = firstSkip(page.headings);
  if (skip) return [h1Finding(page.headings), { id: "headingSkip", severity: "warning", text: `H${skip.from}`, other: `H${skip.to}` }];
  if (page.headings.length > 1) return [h1Finding(page.headings), { id: "headingsGood", severity: "ok", count: page.headings.length }];
  return [h1Finding(page.headings)];
}

function sameAddress(first: URL, second: URL) {
  return first.href.replace(/#.*$/, "") === second.href.replace(/#.*$/, "");
}

function canonicalFindings(page: RawPage, pageUrl: URL | null): Finding {
  const canonicals = page.links.filter((link) => link.rel.includes("canonical"));
  if (canonicals.length === 0) return { id: "canonicalMissing", severity: "warning" };
  if (canonicals.length > 1) return { id: "canonicalMany", severity: "error", count: canonicals.length };
  const { href } = canonicals[0];
  const url = webUrl(href);
  if (!url) return { id: "canonicalRelative", severity: "warning", text: href };
  if (pageUrl && !sameAddress(url, pageUrl)) return { id: "canonicalOther", severity: "info", text: url.href };
  return { id: "canonicalGood", severity: "ok", text: url.href };
}

function socialFindings(page: RawPage): Finding[] {
  const tags = new Set(page.metas.filter((meta) => meta.content).map((meta) => meta.property || meta.name));
  const present = [...tags].some((tag) => tag.startsWith("og:"));
  const missing = openGraphTags.filter((tag) => !tags.has(tag));
  const card = page.metas.find((meta) => meta.content && (meta.name === "twitter:card" || meta.property === "twitter:card"))?.content;
  const twitter: Finding = card ? { id: "twitterGood", severity: "ok", text: card } : { id: "twitterMissing", severity: "info" };
  if (!present) return [{ id: "openGraphMissing", severity: "warning" }, twitter];
  if (missing.length > 0) return [{ id: "openGraphPartial", severity: "warning", count: missing.length, items: missing }, twitter];
  return [{ id: "openGraphGood", severity: "ok" }, twitter];
}

function typesOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(typesOf);
  if (typeof value !== "object" || value === null) return [];
  const own = "@type" in value ? value["@type"] : undefined;
  const types = typeof own === "string" ? [own] : Array.isArray(own) ? own.filter((type): type is string => typeof type === "string") : [];
  return [...types, ...("@graph" in value ? typesOf(value["@graph"]) : [])];
}

function structuredFindings(page: RawPage): Finding[] {
  const results = page.jsonLd.flatMap((block, index) => (block.trim() ? [{ number: index + 1, result: formatJson(block, "none") }] : []));
  if (results.length === 0) return [{ id: "jsonLdNone", severity: "info" }];
  const invalid: Finding[] = results.flatMap(({ number, result }) =>
    result.valid ? [] : [{ id: "jsonLdInvalid", severity: "error", count: number, json: result.error }],
  );
  const valid = results.flatMap(({ result }) => (result.valid ? [JSON.parse(result.text)] : []));
  if (valid.length === 0) return invalid;
  return [...invalid, { id: "jsonLdGood", severity: "ok", count: valid.length, items: [...new Set(valid.flatMap(typesOf))] }];
}

function codeFindings(alternates: Link[]): Finding[] {
  const invalid = new Map<string, string | undefined>();
  const lookalikes = new Map<string, string>();
  for (const { hreflang } of alternates) {
    const code = readHreflang(hreflang);
    if (!code.valid) invalid.set(hreflang, code.suggestion && `${hreflang} → ${code.suggestion}`);
    else if (code.lookalike) lookalikes.set(hreflang, `${hreflang} → ${code.lookalike.code}`);
  }
  const fixes = [...invalid.values()].filter((fix) => fix !== undefined);
  const findings: Finding[] = [];
  if (invalid.size > 0) findings.push({ id: "hreflangInvalid", severity: "error", count: invalid.size, items: [...invalid.keys()], ...(fixes.length > 0 ? { examples: fixes } : {}) });
  if (lookalikes.size > 0) findings.push({ id: "hreflangLookalike", severity: "warning", count: lookalikes.size, items: [...lookalikes.keys()], examples: [...lookalikes.values()] });
  return findings;
}

function hreflangFindings(page: RawPage, pageUrl: URL | null): Finding[] {
  const alternates = page.links.filter((link) => link.rel.includes("alternate") && link.hreflang);
  if (alternates.length === 0) return [{ id: "hreflangNone", severity: "info" }];
  const relative = alternates.filter((link) => !webUrl(link.href)).length;
  const findings = codeFindings(alternates);
  if (relative > 0) findings.push({ id: "hreflangRelative", severity: "warning", count: relative });
  const self = pageUrl && alternates.some((link) => {
    const url = webUrl(link.href);
    return url !== null && sameAddress(url, pageUrl);
  });
  if (pageUrl && !self) findings.push({ id: "hreflangNoSelf", severity: "warning" });
  if (findings.length === 0) findings.push({ id: "hreflangGood", severity: "ok", count: alternates.length });
  if (!alternates.some((link) => link.hreflang.toLowerCase() === xDefault)) findings.push({ id: "hreflangNoDefault", severity: "info" });
  return findings;
}

function languageFindings(page: RawPage, pageUrl: URL | null): Finding[] {
  const lang: Finding = page.lang ? { id: "langGood", severity: "ok", text: page.lang } : { id: "langMissing", severity: "warning" };
  return [lang, ...hreflangFindings(page, pageUrl)];
}

function shortSource(image: Image) {
  if (!image.src) return "—";
  if (image.src.startsWith("data:")) return `${image.src.slice(0, 24)}…`;
  return image.src.length > 120 ? `${image.src.slice(0, 120)}…` : image.src;
}

function imageFindings(page: RawPage): Finding[] {
  const total = page.images.length;
  if (total === 0) return [{ id: "imagesNone", severity: "info" }];
  const missing = page.images.filter((image) => image.alt === null);
  if (missing.length === 0) return [{ id: "imagesGood", severity: "ok", count: total }];
  return [{ id: "imagesNoAlt", severity: "warning", count: missing.length, total, examples: missing.slice(0, maxExamples).map(shortSource) }];
}

function hostOf(url: URL) {
  return url.host.replace(/^www\./, "");
}

function linkKind(href: string, base: URL | null) {
  if (!href || href.startsWith("#") || /^(?:javascript|mailto|tel|sms|data|blob):/i.test(href)) return null;
  const url = resolve(href.startsWith("//") && !base ? `https:${href}` : href, base);
  const written = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href);
  if (!url) return written ? null : "internal";
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!base) return written ? "external" : "internal";
  return hostOf(url) === hostOf(base) ? "internal" : "external";
}

function linkFindings(page: RawPage, base: URL | null): Finding[] {
  const kinds = page.anchors.map((anchor) => linkKind(anchor.href, base));
  const internal = kinds.filter((kind) => kind === "internal").length;
  const external = kinds.filter((kind) => kind === "external").length;
  if (internal + external === 0) return [{ id: "linksNone", severity: "warning" }];
  return [{ id: "links", severity: "info", count: internal, total: external }];
}

function mobileFindings(page: RawPage): Finding[] {
  return [page.metas.some((meta) => meta.name === "viewport" && meta.content) ? { id: "viewportGood", severity: "ok" } : { id: "viewportMissing", severity: "warning" }];
}

function baseOf(page: RawPage, pageUrl: URL | null) {
  if (pageUrl) return pageUrl;
  const canonical = page.links.find((link) => link.rel.includes("canonical"))?.href;
  const shared = page.metas.find((meta) => meta.property === "og:url")?.content;
  return webUrl(canonical) ?? webUrl(shared);
}

export function auditPage(page: RawPage, address = ""): Finding[] {
  const pageUrl = webUrl(address.trim());
  const findings = [
    ...robotsFindings(page),
    ...titleFindings(page),
    ...descriptionFindings(page),
    ...headingFindings(page),
    canonicalFindings(page, pageUrl),
    ...socialFindings(page),
    ...structuredFindings(page),
    ...languageFindings(page, pageUrl),
    ...imageFindings(page),
    ...linkFindings(page, baseOf(page, pageUrl)),
    ...mobileFindings(page),
  ];
  return findings.sort((first, second) => order[first.severity] - order[second.severity]);
}

export function looksLikeAddress(text: string) {
  return /^\s*(?:https?:\/\/|www\.)\S+\s*$/i.test(text);
}

export function looksLikeHtml(text: string) {
  return /<[a-z!]/i.test(text);
}
