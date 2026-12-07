import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { checkSitemap, type IssueId } from "./check";
import { changeFrequencies, type Defaults, isFrequency, isPriority, isW3cDate, type LineProblem, localDate, readList, sitemapFiles } from "./logic";
import type { XmlFailure, XmlProblem } from "./xml";

const skippedTexts: Record<LineProblem, (text: string) => string> = {
  url: (text) => `"${text}" is not a web address with a domain, like https://example.com/page.`,
  space: (text) => `"${text}" has a space: in a URL, write it as %20.`,
  long: () => "The URL is longer than 2,048 characters.",
  field: (text) => `"${text}" is not a date, a change frequency or a priority.`,
  duplicate: () => "The URL is already listed.",
};

const issueTexts: Record<IssueId, string> = {
  namespace: 'The root element needs xmlns="http://www.sitemaps.org/schemas/sitemap/0.9", exactly.',
  wrongChild: "A URL set can only hold <url> entries, and a sitemap index only <sitemap> entries.",
  tooMany: "More than 50,000 entries: split them into several sitemaps listed in a sitemap index.",
  tooBig: "Larger than 50 MB uncompressed: split it into several sitemaps.",
  noLoc: "An entry has no <loc>.",
  badLoc: "<loc> is not a full http or https URL.",
  longLoc: "<loc> is longer than 2,048 characters.",
  badLastmod: "<lastmod> is not a W3C date, like 2026-12-01 or 2026-12-01T10:00:00+00:00.",
  badChangefreq: "<changefreq> must be always, hourly, daily, weekly, monthly, yearly or never, in lowercase.",
  badPriority: "<priority> must be a number from 0.0 to 1.0.",
  empty: "The sitemap has no entries.",
  duplicate: "The same URL is listed more than once.",
  otherHost: "The URL is on a different host than the first one. A sitemap should only list URLs of the site that hosts it.",
  encodeLoc: "<loc> has spaces or characters outside ASCII: percent-encode them.",
  futureLastmod: "<lastmod> is in the future.",
};

const failureTexts: Record<XmlProblem, (failure: XmlFailure) => string> = {
  ampersand: () => 'There is a bare "&": write it as &amp;.',
  lessThan: () => 'There is a bare "<": write it as &lt;.',
  tag: () => "A tag is malformed.",
  attribute: ({ name }) => `An attribute of <${name}> is malformed: put its value in quotes.`,
  mismatch: ({ name, expected }) => (expected ? `</${name}> comes before <${expected}> is closed.` : `</${name}> closes a tag that was never opened.`),
  unclosed: ({ name }) => `<${name}> is never closed.`,
  comment: () => "A comment is never closed with -->.",
  cdata: () => "A CDATA section is never closed with ]]>.",
  textOutside: () => "There is text outside the XML tags. To build a sitemap from a list of URLs, use create_sitemap.",
  afterRoot: () => "There is content after the root element is closed.",
  noRoot: () => "There is no XML element.",
};

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string");
}

function defaultsOf({ lastmod, changefreq, priority }: Record<string, unknown>): Defaults | { error: string } {
  const defaults: Defaults = {};
  if (lastmod !== undefined) {
    if (typeof lastmod !== "string" || !isW3cDate(lastmod)) return { error: "Set lastmod to a W3C date, like 2026-12-01, or leave it out." };
    defaults.lastmod = lastmod;
  }
  if (changefreq !== undefined) {
    if (typeof changefreq !== "string" || !isFrequency(changefreq)) return { error: `Set changefreq to ${changeFrequencies.join(", ")}, or leave it out.` };
    defaults.changefreq = changefreq;
  }
  if (priority !== undefined) {
    const text = typeof priority === "number" ? priority.toFixed(1) : priority;
    if (typeof text !== "string" || !isPriority(text)) return { error: "Set priority to a number from 0.0 to 1.0, or leave it out." };
    defaults.priority = text;
  }
  return defaults;
}

function checkText(xml: string) {
  const report = checkSitemap(xml, localDate(new Date()));
  if (report.state === "broken") {
    const { failure } = report;
    return { valid: false, error: `Line ${failure.line}, column ${failure.column}: ${failureTexts[failure.problem](failure)}` };
  }
  if (report.state === "notSitemap") {
    return { valid: false, error: `This is not a sitemap: its root element is <${report.root}>, not <urlset> or <sitemapindex>.` };
  }
  const { kind, entries, withLastmod, bytes, issues } = report;
  return {
    valid: issues.every((issue) => issue.severity !== "error"),
    kind,
    entries,
    withLastmod,
    bytes,
    issues: issues.map(({ id, severity, count, examples }) => ({ severity, problem: issueTexts[id], count, examples })),
  };
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "create_sitemap",
      description:
        "Builds an XML sitemap (sitemap.xml) from a list of page URLs, like this page. Each item is a URL (https:// is added when it has none), optionally followed by its last change date (2026-12-01), change frequency (weekly) and priority (0.8), separated by spaces; lastmod, changefreq and priority set a value for the items that don't have their own. Normalizes and escapes each URL, drops #fragments and duplicates, points at addresses with spaces, and past 50,000 URLs or 50 MB splits the result into sitemap-1.xml, sitemap-2.xml… plus a sitemap.xml index that assumes the files go in the site root. Returns { files: [{ name, kind, urls, xml }], skipped: [{ item, reason }] }.",
      input: {
        type: "object",
        properties: {
          urls: { type: "array", items: { type: "string" }, description: 'Page URLs, like "https://example.com/" or "https://example.com/blog 2026-12-01 weekly 0.8".' },
          lastmod: { type: "string", description: "Last change date for items without one, like 2026-12-01." },
          changefreq: { type: "string", enum: [...changeFrequencies], description: "Change frequency for items without one. Google ignores it." },
          priority: { type: "string", description: "Priority from 0.0 to 1.0 for items without one. Google ignores it." },
        },
        required: ["urls"],
      },
      readOnly: true,
      run: (input) => {
        if (!isTextList(input.urls)) return { error: "Send urls as a list with at least one URL." };
        const defaults = defaultsOf(input);
        if ("error" in defaults) return defaults;
        const { entries, skipped } = readList(input.urls.map((url) => url.replace(/\r?\n/g, " ")).join("\n"), defaults);
        return {
          files: sitemapFiles(entries),
          skipped: skipped.map(({ line, problem, text }) => ({ item: line, reason: skippedTexts[problem](text) })),
        };
      },
    },
    {
      name: "check_sitemap",
      description:
        "Checks an XML sitemap or sitemap index, like this page: well-formed XML (with the line and column of the first error), the sitemap namespace, the 50,000-entry and 50 MB limits, and every <loc>, <lastmod>, <changefreq> and <priority>, plus duplicates, URLs on other hosts and dates in the future. Returns { valid, kind, entries, withLastmod, bytes, issues: [{ severity, problem, count, examples: [{ line, text }] }] }, or { valid: false, error } when the text can't be read as a sitemap.",
      input: {
        type: "object",
        properties: { xml: { type: "string", description: "The full content of the sitemap file." } },
        required: ["xml"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.xml !== "string" || !input.xml.trim()) return { error: "Send xml with the content of the sitemap." };
        return checkText(input.xml);
      },
    },
  ];
}
