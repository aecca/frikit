import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [createSitemap, checkSitemap] = agentTools("es");
const signal = new AbortController().signal;

describe("create_sitemap", () => {
  it("is a read-only tool that asks for the urls", () => {
    expect(createSitemap.name).toBe("create_sitemap");
    expect(createSitemap.readOnly).toBe(true);
    expect(createSitemap.input).toMatchObject({ required: ["urls"] });
  });

  it("builds the file and lists what it skipped", () => {
    const result = createSitemap.run(
      { urls: ["https://ejemplo.com/", "https://ejemplo.com/blog 2026-12-01 weekly", "ejemplo.com/mi página", "ejemplo.com/"], lastmod: "2026-12-06", priority: 0.5 },
      signal,
    );
    expect(result).toMatchObject({
      files: [{ name: "sitemap.xml", kind: "urlset", urls: 2 }],
      skipped: [
        { item: 3, reason: '"ejemplo.com/mi página" has a space: in a URL, write it as %20.' },
        { item: 4, reason: "The URL is already listed." },
      ],
    });
    expect(result).toHaveProperty(
      ["files", 0, "xml"],
      expect.stringContaining("<loc>https://ejemplo.com/blog</loc>\n    <lastmod>2026-12-01</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.5</priority>"),
    );
  });

  it("explains wrong defaults", () => {
    expect(createSitemap.run({ urls: [] }, signal)).toEqual({ error: "Send urls as a list with at least one URL." });
    expect(createSitemap.run({ urls: ["https://a.com/"], lastmod: "ayer" }, signal)).toHaveProperty("error");
    expect(createSitemap.run({ urls: ["https://a.com/"], changefreq: "Weekly" }, signal)).toHaveProperty("error");
    expect(createSitemap.run({ urls: ["https://a.com/"], priority: 3 }, signal)).toHaveProperty("error");
  });
});

describe("check_sitemap", () => {
  it("reports problems in plain words", () => {
    const xml = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>https://a.com/</loc><priority>alta</priority></url>\n</urlset>';
    expect(checkSitemap.run({ xml }, signal)).toEqual({
      valid: false,
      kind: "urlset",
      entries: 1,
      withLastmod: 0,
      bytes: xml.length,
      issues: [{ severity: "error", problem: "<priority> must be a number from 0.0 to 1.0.", count: 1, examples: [{ line: 2, text: "alta" }] }],
    });
  });

  it("points at broken XML and at files that aren't sitemaps", () => {
    expect(checkSitemap.run({ xml: "<urlset>\n<url><loc>https://a.com/?a=1&b=2</loc></url></urlset>" }, signal)).toEqual({
      valid: false,
      error: 'Line 2, column 29: There is a bare "&": write it as &amp;.',
    });
    expect(checkSitemap.run({ xml: "<html></html>" }, signal)).toMatchObject({ valid: false, error: expect.stringContaining("<html>") });
    expect(checkSitemap.run({ xml: " " }, signal)).toHaveProperty("error");
  });
});
