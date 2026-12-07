import type { AgentTool } from "~/lib/agent";
import { type Hreflang, type HreflangProblem, xDefault } from "~/lib/hreflang";
import type { Lang } from "~/lib/paths";
import { alternatesOf, checkRows, displayName, outputsOf, type Row, type RowCheck } from "./logic";

const codeProblems: Record<HreflangProblem, (code: string) => string> = {
  empty: () => "hreflang is empty.",
  format: (code) => `"${code}" is not a language code. Use a language, optionally followed by a country, like es or es-PE.`,
  language: (code) => `"${code}" does not start with an ISO 639-1 language code, like es, pt or en.`,
  region: (code) => `"${code}" has a country that is not an ISO 3166-1 code, like PE or MX.`,
  numericRegion: (code) => `"${code}" uses a numeric region, which search engines ignore. Use the language alone or one version per country.`,
};

function rowOf(value: unknown): Row | null {
  if (typeof value !== "object" || value === null || !("hreflang" in value) || !("url" in value)) return null;
  const { hreflang, url } = value;
  return typeof hreflang === "string" && typeof url === "string" ? { code: hreflang, url } : null;
}

function rowsOf(input: Record<string, unknown>): Row[] | { error: string } {
  const { versions, x_default: fallback } = input;
  const rows = Array.isArray(versions) ? versions.map(rowOf) : [];
  if (rows.length === 0 || rows.some((row) => row === null)) {
    return { error: 'Send versions as a list of { "hreflang": "es-PE", "url": "https://example.com/pe/" }.' };
  }
  if (fallback !== undefined && typeof fallback !== "string") return { error: "Send x_default as a full URL, or leave it out." };
  const filled = rows.flatMap((row) => row ?? []);
  return fallback === undefined ? filled : [...filled, { code: xDefault, url: fallback }];
}

function codeFix(row: Row, code: Hreflang) {
  if (code.valid) return [];
  const text = codeProblems[code.problem](row.code);
  return [code.suggestion ? `${text} Did you mean ${code.suggestion}?` : text];
}

function fixesOf(row: Row, { code, url, duplicate }: RowCheck) {
  return [
    ...codeFix(row, code),
    ...(duplicate ? [`"${row.code}" is listed more than once. Each code can point to one URL only.`] : []),
    ...(url.ok ? [] : [url.problem === "empty" ? "url is empty." : `"${row.url}" is not a full URL. Write it with https:// and the domain.`]),
  ];
}

function notesOf(checks: RowCheck[]) {
  return checks.flatMap(({ code }) => {
    if (!code.valid || !code.lookalike) return [];
    const { region, code: fix } = code.lookalike;
    const country = displayName(region, "en", "region");
    return [`"${code.code}" is the code for ${displayName(code.code, "en", "language")}. If you meant ${country}, use ${fix}.`];
  });
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "create_hreflang_tags",
      description:
        "Builds hreflang annotations for the language and country versions of one page, like this page: <link rel=\"alternate\" hreflang> tags for the HTML <head>, the same set as xhtml:link entries for an XML sitemap, and an HTTP Link header for PDFs and other files. Checks every code (an ISO 639-1 language, optionally followed by an ISO 3166-1 country, like es, es-PE or zh-Hant-TW), fixes case and underscores, and puts x-default last. Returns { html, sitemap, header, notes } where notes flags codes that look like a country by mistake, or { error, problems } listing what to fix in each version.",
      input: {
        type: "object",
        properties: {
          versions: {
            type: "array",
            description: "Every version of the page, including the one the tags go on.",
            items: {
              type: "object",
              properties: {
                hreflang: { type: "string", description: "Language, optionally with a country, like es or es-PE." },
                url: { type: "string", description: "Full URL of that version, with https://." },
              },
              required: ["hreflang", "url"],
            },
          },
          x_default: { type: "string", description: "Full URL for everyone else, often the home page or a language picker." },
        },
        required: ["versions"],
      },
      readOnly: true,
      run: (input) => {
        const rows = rowsOf(input);
        if ("error" in rows) return rows;
        const checks = checkRows(rows);
        const fallback = input.x_default === undefined ? -1 : rows.length - 1;
        const problems = rows.flatMap((row, index) => {
          const fixes = fixesOf(row, checks[index]);
          return fixes.length ? [{ version: index === fallback ? "x_default" : index + 1, hreflang: row.code, url: row.url, fixes }] : [];
        });
        if (problems.length) return { error: "Some versions need a fix.", problems };
        return { ...outputsOf(alternatesOf(checks)), notes: notesOf(checks) };
      },
    },
  ];
}
