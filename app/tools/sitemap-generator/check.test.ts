import { describe, expect, it } from "vitest";
import { checkSitemap, type SitemapReport } from "./check";
import { readList, sitemapFiles } from "./logic";

const today = "2026-12-06";

function urlset(body: string, namespace = "http://www.sitemaps.org/schemas/sitemap/0.9") {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${namespace}">\n${body}\n</urlset>\n`;
}

function issuesOf(report: SitemapReport) {
  if (report.state !== "read") throw new Error(`expected a sitemap, got ${report.state}`);
  return Object.fromEntries(report.issues.map((issue) => [issue.id, issue.examples.map((example) => [example.line, example.text])]));
}

describe("checkSitemap", () => {
  it("passes what the generator writes", () => {
    const { entries } = readList("https://ejemplo.com/ 2026-12-01 weekly 0.8\nhttps://ejemplo.com/a?x=1&y=2");
    const report = checkSitemap(sitemapFiles(entries)[0].xml, today);
    expect(report).toMatchObject({ state: "read", kind: "urlset", entries: 2, withLastmod: 1, lineNumbers: true, issues: [] });
  });

  it("finds wrong values in each entry", () => {
    const report = checkSitemap(
      urlset(
        [
          "<url><loc>/relativa</loc></url>",
          "<url><lastmod>2026-12-01</lastmod></url>",
          "<url><loc>https://ejemplo.com/a b</loc><lastmod>01/12/2026</lastmod><changefreq>Weekly</changefreq><priority>2</priority></url>",
          "<url><loc>https://ejemplo.com/</loc><lastmod>2027-01-01</lastmod></url>",
          "<url><loc>https://ejemplo.com/</loc></url>",
          "<url><loc>https://otro.com/</loc></url>",
        ].join("\n"),
      ),
      today,
    );
    expect(issuesOf(report)).toEqual({
      noLoc: [[4, ""]],
      badLoc: [[3, "/relativa"]],
      badLastmod: [[5, "01/12/2026"]],
      badChangefreq: [[5, "Weekly"]],
      badPriority: [[5, "2"]],
      duplicate: [[7, "https://ejemplo.com/"]],
      otherHost: [[8, "https://otro.com/"]],
      encodeLoc: [[5, "https://ejemplo.com/a b"]],
      futureLastmod: [[6, "2027-01-01"]],
    });
    expect(report).toMatchObject({ entries: 6, withLastmod: 3 });
  });

  it("orders errors before warnings", () => {
    const report = checkSitemap(urlset("<url><loc>https://a.com/</loc></url>\n<url><loc>https://a.com/</loc></url>", "https://www.sitemaps.org/schemas/sitemap/0.9"), today);
    if (report.state !== "read") throw new Error("expected a sitemap");
    expect(report.issues.map((issue) => [issue.id, issue.severity])).toEqual([
      ["namespace", "error"],
      ["duplicate", "warning"],
    ]);
  });

  it("checks sitemap indexes and entries in the wrong kind of file", () => {
    const report = checkSitemap(
      '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://a.com/s1.xml</loc><lastmod>2026-12-01T10:00:00+00:00</lastmod></sitemap><url><loc>https://a.com/</loc></url></sitemapindex>',
      today,
    );
    expect(report).toMatchObject({ state: "read", kind: "sitemapindex", entries: 1, withLastmod: 1, lineNumbers: false });
    expect(issuesOf(report)).toEqual({ wrongChild: [[1, "url"]] });
    expect(issuesOf(checkSitemap(urlset(""), today))).toEqual({ empty: [[2, ""]] });
  });

  it("keeps a few examples and the full count", () => {
    const body = Array.from({ length: 8 }, () => "<url><loc>nada</loc></url>").join("\n");
    const report = checkSitemap(urlset(body), today);
    if (report.state !== "read") throw new Error("expected a sitemap");
    expect(report.issues[0]).toMatchObject({ id: "badLoc", count: 8 });
    expect(report.issues[0].examples).toHaveLength(5);
  });

  it("says when the text is not a sitemap", () => {
    expect(checkSitemap("<!DOCTYPE html><html><body></body></html>", today)).toEqual({ state: "notSitemap", root: "html" });
    expect(checkSitemap("<urlset><url><loc>https://a.com/?a=1&b=2</loc></url></urlset>", today)).toMatchObject({
      state: "broken",
      failure: { problem: "ampersand", line: 1 },
    });
  });
});
