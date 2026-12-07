import { describe, expect, it } from "vitest";
import { isPriority, isW3cDate, readList, sitemapFiles, sitemapIndex } from "./logic";
import { readXml } from "./xml";

describe("field checks", () => {
  it("accepts W3C dates and real calendar days only", () => {
    expect(["2026-12-06", "2026-12-06T10:30Z", "2026-12-06T10:30:15.5-05:00", "2024-02-29"].every(isW3cDate)).toBe(true);
    expect(["2026-13-01", "2025-02-29", "2026-12-06T10:30", "06/12/2026", "2026-12-06T25:00Z", "2026"].some(isW3cDate)).toBe(false);
  });

  it("accepts priorities from 0 to 1", () => {
    expect(["0", "1", "0.5", ".8", "1.0"].every(isPriority)).toBe(true);
    expect(["1.5", "-0.1", "2", "0,5", "alta"].some(isPriority)).toBe(false);
  });
});

describe("readList", () => {
  it("reads one address per line with optional fields in any order", () => {
    const list = readList(
      [
        "https://Ejemplo.com/ 2026-12-01 weekly 0.8",
        "",
        "  https://ejemplo.com/blog?page=2&sort=new#top   MONTHLY ",
        "https://ejemplo.com/contacto",
      ].join("\n"),
      { lastmod: "2026-12-06" },
    );
    expect(list.entries).toEqual([
      { loc: "https://ejemplo.com/", lastmod: "2026-12-01", changefreq: "weekly", priority: "0.8" },
      { loc: "https://ejemplo.com/blog?page=2&sort=new", lastmod: "2026-12-06", changefreq: "monthly" },
      { loc: "https://ejemplo.com/contacto", lastmod: "2026-12-06" },
    ]);
    expect(list.skipped).toEqual([]);
    expect(list.hosts).toBe(1);
  });

  it("reads lists pasted from a spreadsheet", () => {
    const list = readList(['url,lastmod,priority', '"https://a.com/x,y","2026-01-02",".5"', "https://a.com/z;2026-01-03;;", "https://b.com/"].join("\n"));
    expect(list.entries).toEqual([
      { loc: "https://a.com/x,y", lastmod: "2026-01-02", priority: "0.5" },
      { loc: "https://a.com/z", lastmod: "2026-01-03" },
      { loc: "https://b.com/" },
    ]);
    expect(list.hosts).toBe(2);
  });

  it("skips lines it can't use and says why", () => {
    const list = readList(
      ["/contacto", "https://a.com/ semanal", "https://a.com/", "https://a.com/#otra", `https://a.com/${"x".repeat(2100)}`, "https://a.com/b 06/12/2026", "mailto:hola@a.com"].join("\n"),
    );
    expect(list.entries).toEqual([{ loc: "https://a.com/" }]);
    expect(list.skipped.map(({ line, problem, text }) => [line, problem, text.slice(0, 20)])).toEqual([
      [1, "url", "/contacto"],
      [2, "field", "semanal"],
      [4, "duplicate", "https://a.com/"],
      [5, "long", "https://a.com/xxxxxx"],
      [6, "field", "06/12/2026"],
      [7, "url", "mailto:hola@a.com"],
    ]);
  });

  it("points at a space inside an address instead of blaming the next word", () => {
    const list = readList(["https://ejemplo.com/mi página", "https://ejemplo.com/mi página de ofertas 2026-12-01 weekly"].join("\n"));
    expect(list.entries).toEqual([]);
    expect(list.skipped).toEqual([
      { line: 1, problem: "space", text: "https://ejemplo.com/mi página" },
      { line: 2, problem: "space", text: "https://ejemplo.com/mi página de ofertas" },
    ]);
  });

  it("accepts addresses without https://, like the other tools", () => {
    const list = readList(["ejemplo.com/x", "www.ejemplo.com 2026-12-01", "//ejemplo.com/y", "niño.pe/año"].join("\n"));
    expect(list.entries).toEqual([
      { loc: "https://ejemplo.com/x" },
      { loc: "https://www.ejemplo.com/", lastmod: "2026-12-01" },
      { loc: "https://ejemplo.com/y" },
      { loc: "https://xn--nio-8ma.pe/a%C3%B1o" },
    ]);
    expect(list.skipped).toEqual([]);
  });
});

describe("sitemapFiles", () => {
  const entries = [
    { loc: "https://ejemplo.com/?a=1&b=2", lastmod: "2026-12-06", changefreq: "daily" as const, priority: "1.0" },
    { loc: "https://ejemplo.com/it's" },
    { loc: "https://ejemplo.com/c" },
  ];

  it("writes one valid file with escaped addresses", () => {
    const [file] = sitemapFiles(entries);
    expect(file).toMatchObject({ name: "sitemap.xml", kind: "urlset", urls: 3 });
    expect(file.xml).toContain("<loc>https://ejemplo.com/?a=1&amp;b=2</loc>\n    <lastmod>2026-12-06</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>");
    expect(file.xml).toContain("<loc>https://ejemplo.com/it&apos;s</loc>");
    const read = readXml(file.xml);
    expect("root" in read && read.root.children).toHaveLength(3);
  });

  it("splits by count or size and adds an index", () => {
    const byCount = sitemapFiles(entries, { urls: 2, bytes: 1_000_000, urlLength: 2048 });
    expect(byCount.map(({ name, kind, urls }) => [name, kind, urls])).toEqual([
      ["sitemap.xml", "index", 3],
      ["sitemap-1.xml", "urlset", 2],
      ["sitemap-2.xml", "urlset", 1],
    ]);
    expect(byCount[0].xml).toBe(sitemapIndex(["https://ejemplo.com/sitemap-1.xml", "https://ejemplo.com/sitemap-2.xml"]));
    const bySize = sitemapFiles(entries, { urls: 10, bytes: 300, urlLength: 2048 });
    expect(bySize.length).toBeGreaterThan(2);
    expect(bySize.slice(1).every((file) => new TextEncoder().encode(file.xml).length <= 300)).toBe(true);
  });

  it("writes nothing without addresses", () => {
    expect(sitemapFiles([])).toEqual([]);
  });
});
