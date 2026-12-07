import { readableUrl, webAddress } from "~/lib/web-url";

export const utmFields = ["source", "medium", "campaign", "term", "content", "id"] as const;

export type UtmField = (typeof utmFields)[number];

export type UtmValues = Record<UtmField, string>;

export type UtmLink = { line: number; base: string; url: string | null; shown: string | null };

export const emptyValues: UtmValues = { source: "", medium: "", campaign: "", term: "", content: "", id: "" };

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

export function missingFields(values: UtmValues) {
  return (["medium", "campaign"] as const).filter((field) => !values[field].trim());
}

export function buildUtmUrl(base: string, values: UtmValues, clean: boolean) {
  const url = webAddress(base);
  if (!url) return null;
  const kept = url.search
    .slice(1)
    .split("&")
    .filter((pair) => pair && !utmKeys.has(decodedKey(pair)));
  const added = utmFields.flatMap((field) => {
    const value = clean && field !== "id" ? cleanValue(values[field]) : values[field].trim();
    return value ? [`utm_${field}=${encodeURIComponent(value)}`] : [];
  });
  const query = [...kept, ...added].join("&");
  return `${url.origin}${url.pathname}${query ? `?${query}` : ""}${url.hash}`;
}

export function buildUtmLinks(text: string, values: UtmValues, clean: boolean): UtmLink[] {
  return text.split(/\r\n|\r|\n/).flatMap((line, index) => {
    const base = line.trim();
    if (!base) return [];
    const url = buildUtmUrl(base, values, clean);
    return [{ line: index + 1, base, url, shown: url && readableUrl(url) }];
  });
}
