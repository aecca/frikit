export const utmFields = ["source", "medium", "campaign", "term", "content"] as const;

export type UtmField = (typeof utmFields)[number];

export type UtmValues = Record<UtmField, string>;

export type UtmLink = { line: number; base: string; url: string | null };

const utmKeys = new Set(utmFields.map((field) => `utm_${field}`));

export function cleanValue(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, "_");
}

function decodedKey(pair: string) {
  const key = pair.split("=")[0].replace(/\+/g, " ");
  try {
    return decodeURIComponent(key).toLowerCase();
  } catch {
    return key.toLowerCase();
  }
}

function toUrl(text: string) {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

export function parseBase(text: string) {
  const trimmed = text.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const written = /^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed.replace(/^\/\//, "")}`;
  const url = toUrl(written);
  if (!url || (url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname.includes(".")) return null;
  return url;
}

export function buildUtmUrl(base: string, values: UtmValues, clean: boolean) {
  const url = parseBase(base);
  if (!url) return null;
  const kept = url.search
    .slice(1)
    .split("&")
    .filter((pair) => pair && !utmKeys.has(decodedKey(pair)));
  const added = utmFields.flatMap((field) => {
    const value = clean ? cleanValue(values[field]) : values[field].trim();
    return value ? [`utm_${field}=${encodeURIComponent(value)}`] : [];
  });
  const query = [...kept, ...added].join("&");
  return `${url.origin}${url.pathname}${query ? `?${query}` : ""}${url.hash}`;
}

export function buildUtmLinks(text: string, values: UtmValues, clean: boolean): UtmLink[] {
  return text.split(/\r\n|\r|\n/).flatMap((line, index) => {
    const base = line.trim();
    return base ? [{ line: index + 1, base, url: buildUtmUrl(base, values, clean) }] : [];
  });
}
