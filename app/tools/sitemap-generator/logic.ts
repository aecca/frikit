import { utf8Length } from "~/lib/text";
import { webAddress } from "~/lib/web-url";

export const changeFrequencies = ["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"] as const;

export type ChangeFrequency = (typeof changeFrequencies)[number];

export const priorities = ["1.0", "0.9", "0.8", "0.7", "0.6", "0.5", "0.4", "0.3", "0.2", "0.1", "0.0"];

export const limits = { urls: 50_000, bytes: 50 * 1024 * 1024, urlLength: 2048 };

export const sitemapNamespace = "http://www.sitemaps.org/schemas/sitemap/0.9";

export type Entry = { loc: string; lastmod?: string; changefreq?: ChangeFrequency; priority?: string };

export type Defaults = Omit<Entry, "loc">;

export type LineProblem = "url" | "space" | "long" | "field" | "duplicate";

export type Skipped = { line: number; problem: LineProblem; text: string };

export type UrlList = { entries: Entry[]; skipped: Skipped[]; hosts: number };

export type SitemapFile = { name: string; kind: "urlset" | "index"; urls: number; xml: string };

const datePattern = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-](\d{2}):(\d{2})))?$/;
const header = /^(?:urls?|loc|links?|enlaces?|páginas?|pages?)$/i;
const quotes = /^["']+|["']+$/g;
const fieldWords = new Set(
  "siempre hora horario diario diaria diariamente semanal semanalmente quincenal mensual mensualmente anual anualmente nunca sempre diário diária mensal alta alto media medio baja bajo baixa baixo média médio high medium low".split(" "),
);

function upTo(value: string | undefined, max: number) {
  return value === undefined || Number(value) <= max;
}

export function isW3cDate(text: string) {
  const match = datePattern.exec(text);
  if (!match) return false;
  const [, year, month, day, hour, minute, second, offsetHour, offsetMinute] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const real = date.getUTCFullYear() === Number(year) && date.getUTCMonth() === Number(month) - 1 && date.getUTCDate() === Number(day);
  return real && upTo(hour, 23) && upTo(minute, 59) && upTo(second, 59) && upTo(offsetHour, 14) && upTo(offsetMinute, 59);
}

export function isFrequency(text: string): text is ChangeFrequency {
  return changeFrequencies.some((value) => value === text);
}

export function isPriority(text: string) {
  return /^(?:0|1|0?\.\d+|1\.0+)$/.test(text);
}

export function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function webUrl(text: string) {
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

function fieldOf(token: string): Defaults | null {
  if (isW3cDate(token)) return { lastmod: token };
  const lower = token.toLowerCase();
  if (isFrequency(lower)) return { changefreq: lower };
  if (isPriority(token)) return { priority: token.startsWith(".") ? `0${token}` : token };
  return null;
}

function looksLikeField(token: string) {
  return /^[\d.,:/+-]+(?:t[\d:.,+-]*z?)?$/i.test(token) || fieldWords.has(token.toLowerCase());
}

function unquote(token: string) {
  return token.replace(quotes, "");
}

function splitSeparated(token: string) {
  for (const separator of token.matchAll(/[,;]/g)) {
    const rest = token.slice(separator.index + 1).split(/[,;]/).map(unquote).filter(Boolean);
    if (rest.every((part) => fieldOf(part))) return [token.slice(0, separator.index), ...rest];
  }
  return [token];
}

function tokensOf(line: string) {
  return line.trim().split(/\s+/).flatMap(splitSeparated).map(unquote).filter(Boolean);
}

function entryOf([first, ...rest]: string[], defaults: Defaults): Entry | { problem: LineProblem; text: string } {
  const url = webAddress(first);
  if (!url) return { problem: "url", text: first };
  url.hash = "";
  if (url.href.length > limits.urlLength) return { problem: "long", text: first };
  const entry: Entry = { loc: url.href, ...defaults };
  for (const [index, token] of rest.entries()) {
    const field = fieldOf(token);
    if (field) {
      Object.assign(entry, field);
      continue;
    }
    if (looksLikeField(token)) return { problem: "field", text: token };
    const end = rest.findIndex((item, at) => at > index && (fieldOf(item) || looksLikeField(item)));
    return { problem: "space", text: [first, ...rest.slice(0, end === -1 ? rest.length : end)].join(" ") };
  }
  return entry;
}

export function readList(text: string, defaults: Defaults = {}): UrlList {
  const entries: Entry[] = [];
  const skipped: Skipped[] = [];
  const seen = new Set<string>();
  let started = false;
  text.split(/\r?\n/).forEach((raw, index) => {
    const tokens = tokensOf(raw);
    if (tokens.length === 0) return;
    const first = !started;
    started = true;
    if (first && header.test(tokens[0])) return;
    const entry = entryOf(tokens, defaults);
    if ("problem" in entry) skipped.push({ line: index + 1, problem: entry.problem, text: entry.text });
    else if (seen.has(entry.loc)) skipped.push({ line: index + 1, problem: "duplicate", text: entry.loc });
    else {
      seen.add(entry.loc);
      entries.push(entry);
    }
  });
  return { entries, skipped, hosts: new Set(entries.map((entry) => new URL(entry.loc).host)).size };
}

export function escapeXml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function entryXml({ loc, lastmod, changefreq, priority }: Entry) {
  const fields = [`    <loc>${escapeXml(loc)}</loc>`];
  if (lastmod) fields.push(`    <lastmod>${lastmod}</lastmod>`);
  if (changefreq) fields.push(`    <changefreq>${changefreq}</changefreq>`);
  if (priority) fields.push(`    <priority>${priority}</priority>`);
  return `  <url>\n${fields.join("\n")}\n  </url>\n`;
}

const declaration = '<?xml version="1.0" encoding="UTF-8"?>\n';
const urlsetStart = `${declaration}<urlset xmlns="${sitemapNamespace}">\n`;
const urlsetEnd = "</urlset>\n";

function groupsOf(entries: Entry[], limit: { urls: number; bytes: number }) {
  const frame = utf8Length(urlsetStart + urlsetEnd);
  const groups: string[][] = [];
  let current: string[] = [];
  let bytes = frame;
  for (const entry of entries) {
    const part = entryXml(entry);
    const size = utf8Length(part);
    if (current.length > 0 && (current.length >= limit.urls || bytes + size > limit.bytes)) {
      groups.push(current);
      current = [];
      bytes = frame;
    }
    current.push(part);
    bytes += size;
  }
  if (current.length > 0) groups.push(current);
  return groups;
}

export function sitemapIndex(locs: string[]) {
  const items = locs.map((loc) => `  <sitemap>\n    <loc>${escapeXml(loc)}</loc>\n  </sitemap>\n`).join("");
  return `${declaration}<sitemapindex xmlns="${sitemapNamespace}">\n${items}</sitemapindex>\n`;
}

export function sitemapFiles(entries: Entry[], limit = limits): SitemapFile[] {
  const groups = groupsOf(entries, limit);
  const urlset = (parts: string[], name: string): SitemapFile => ({ name, kind: "urlset", urls: parts.length, xml: urlsetStart + parts.join("") + urlsetEnd });
  if (groups.length <= 1) return groups.map((parts) => urlset(parts, "sitemap.xml"));
  const files = groups.map((parts, index) => urlset(parts, `sitemap-${index + 1}.xml`));
  const origin = new URL(entries[0].loc).origin;
  const index = sitemapIndex(files.map((file) => `${origin}/${file.name}`));
  return [{ name: "sitemap.xml", kind: "index", urls: entries.length, xml: index }, ...files];
}
