import { utf8Length } from "~/lib/text";
import { isFrequency, isPriority, isW3cDate, limits, sitemapNamespace, webUrl } from "./logic";
import { childText, readXml, type XmlFailure, type XmlNode } from "./xml";

export type SitemapKind = "urlset" | "sitemapindex";

export const issueIds = [
  "namespace",
  "wrongChild",
  "tooMany",
  "tooBig",
  "noLoc",
  "badLoc",
  "longLoc",
  "badLastmod",
  "badChangefreq",
  "badPriority",
  "empty",
  "duplicate",
  "otherHost",
  "encodeLoc",
  "futureLastmod",
] as const;

export type IssueId = (typeof issueIds)[number];

export type IssueSeverity = "error" | "warning";

export type Example = { line: number; text: string };

export type Issue = { id: IssueId; severity: IssueSeverity; count: number; examples: Example[] };

export type SitemapReport =
  | { state: "broken"; failure: XmlFailure }
  | { state: "notSitemap"; root: string }
  | { state: "read"; kind: SitemapKind; entries: number; withLastmod: number; bytes: number; lineNumbers: boolean; issues: Issue[] };

const warnings = new Set<IssueId>(["empty", "duplicate", "otherHost", "encodeLoc", "futureLastmod"]);
const maxExamples = 5;

type Context = { add: (id: IssueId, line: number, text: string) => void; seen: Set<string>; host: string | null; latest: string };

function collector() {
  const found = new Map<IssueId, Issue>();
  const add = (id: IssueId, line: number, text: string) => {
    const issue = found.get(id) ?? { id, severity: warnings.has(id) ? "warning" : "error", count: 0, examples: [] };
    issue.count += 1;
    if (issue.examples.length < maxExamples) issue.examples.push({ line, text });
    found.set(id, issue);
  };
  return { add, list: () => issueIds.flatMap((id) => found.get(id) ?? []) };
}

function checkLoc(loc: string, line: number, context: Context) {
  const url = webUrl(loc);
  if (!url) return context.add("badLoc", line, loc);
  if (loc.length > limits.urlLength) context.add("longLoc", line, loc);
  if (/[^\x21-\x7e]/.test(loc)) context.add("encodeLoc", line, loc);
  if (context.seen.has(url.href)) context.add("duplicate", line, loc);
  context.seen.add(url.href);
  context.host ??= url.host;
  if (url.host !== context.host) context.add("otherHost", line, loc);
}

function checkFields(node: XmlNode, context: Context) {
  const changefreq = childText(node, "changefreq");
  if (changefreq !== null && !isFrequency(changefreq)) context.add("badChangefreq", node.line, changefreq);
  const priority = childText(node, "priority");
  if (priority !== null && !isPriority(priority)) context.add("badPriority", node.line, priority);
}

function checkEntry(node: XmlNode, kind: SitemapKind, context: Context) {
  const loc = childText(node, "loc");
  if (loc) checkLoc(loc, node.line, context);
  else context.add("noLoc", node.line, "");
  const lastmod = childText(node, "lastmod");
  if (lastmod !== null && !isW3cDate(lastmod)) context.add("badLastmod", node.line, lastmod);
  else if (lastmod !== null && lastmod.slice(0, 10) > context.latest) context.add("futureLastmod", node.line, lastmod);
  if (kind === "urlset") checkFields(node, context);
  return lastmod !== null;
}

function dayAfter(today: string) {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function checkRoot(root: XmlNode, kind: SitemapKind, today: string, bytes: number): SitemapReport {
  const issues = collector();
  const context: Context = { add: issues.add, seen: new Set(), host: null, latest: dayAfter(today) };
  const namespace = root.attributes.xmlns ?? "";
  if (namespace !== sitemapNamespace) issues.add("namespace", root.line, namespace);
  const entryName = kind === "urlset" ? "url" : "sitemap";
  const wrongName = kind === "urlset" ? "sitemap" : "url";
  const entries = root.children.filter((child) => child.name === entryName);
  for (const child of root.children) if (child.name === wrongName) issues.add("wrongChild", child.line, child.name);
  if (entries.length === 0) issues.add("empty", root.line, "");
  if (entries.length > limits.urls) issues.add("tooMany", root.line, String(entries.length));
  if (bytes > limits.bytes) issues.add("tooBig", root.line, String(bytes));
  const withLastmod = entries.filter((entry) => checkEntry(entry, kind, context)).length;
  const lineNumbers = entries.length > 1 && entries[0].line !== entries.at(-1)?.line;
  return { state: "read", kind, entries: entries.length, withLastmod, bytes, lineNumbers, issues: issues.list() };
}

export function checkSitemap(text: string, today: string): SitemapReport {
  const read = readXml(text);
  if ("failure" in read) return { state: "broken", failure: read.failure };
  const { root } = read;
  if (root.name !== "urlset" && root.name !== "sitemapindex") return { state: "notSitemap", root: root.name };
  return checkRoot(root, root.name, today, utf8Length(text));
}
