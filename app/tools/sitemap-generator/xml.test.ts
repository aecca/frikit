import { describe, expect, it } from "vitest";
import { childText, readXml } from "./xml";

function failureOf(text: string) {
  const read = readXml(text);
  return "failure" in read ? read.failure : null;
}

describe("readXml", () => {
  it("reads elements, attributes, text and line numbers", () => {
    const read = readXml(
      [
        '﻿<?xml version="1.0" encoding="UTF-8"?>',
        "<!-- generated -->",
        "<urlset xmlns='http://www.sitemaps.org/schemas/sitemap/0.9'>",
        "  <url>",
        "    <loc> https://ejemplo.com/?a=1&amp;b=&#50; </loc>",
        "    <xhtml:link rel=\"alternate\" hreflang=\"en\" href=\"https://ejemplo.com/en/\"/>",
        "  </url>",
        "  <url><loc><![CDATA[https://ejemplo.com/b?c=1&d=2]]></loc></url>",
        "</urlset>",
        "",
      ].join("\n"),
    );
    if (!("root" in read)) throw new Error("expected a document");
    const { root } = read;
    expect(root.name).toBe("urlset");
    expect(root.attributes.xmlns).toBe("http://www.sitemaps.org/schemas/sitemap/0.9");
    expect(root.line).toBe(3);
    expect(root.children.map((child) => child.line)).toEqual([4, 8]);
    expect(childText(root.children[0], "loc")).toBe("https://ejemplo.com/?a=1&b=2");
    expect(root.children[0].children[1].attributes).toEqual({ rel: "alternate", hreflang: "en", href: "https://ejemplo.com/en/" });
    expect(childText(root.children[1], "loc")).toBe("https://ejemplo.com/b?c=1&d=2");
    expect(childText(root.children[1], "lastmod")).toBeNull();
  });

  it("points at a bare ampersand, the most common mistake", () => {
    expect(failureOf("<urlset>\n  <url><loc>https://a.com/?x=1&y=2</loc></url>\n</urlset>")).toEqual({
      problem: "ampersand",
      line: 2,
      column: 31,
    });
    expect(failureOf('<urlset a="x&y"/>')).toMatchObject({ problem: "ampersand", line: 1, column: 13 });
    expect(failureOf("<urlset><url><loc>a &nbsp; b</loc></url></urlset>")).toMatchObject({ problem: "ampersand" });
  });

  it("finds tags that are closed in the wrong order or never", () => {
    expect(failureOf("<urlset>\n<url><loc>x</url>\n</urlset>")).toEqual({ problem: "mismatch", line: 2, column: 12, name: "url", expected: "loc" });
    expect(failureOf("<urlset>\n  <url>\n")).toEqual({ problem: "unclosed", line: 2, column: 3, name: "url" });
    expect(failureOf("<urlset></url>")).toMatchObject({ problem: "mismatch", name: "url", expected: "urlset" });
  });

  it("rejects text and elements outside a single root", () => {
    expect(failureOf("")).toMatchObject({ problem: "noRoot" });
    expect(failureOf("https://a.com/\nhttps://b.com/")).toMatchObject({ problem: "textOutside", line: 1 });
    expect(failureOf("<urlset/>\n<urlset/>")).toMatchObject({ problem: "afterRoot", line: 2 });
    expect(failureOf("<urlset></urlset> x")).toMatchObject({ problem: "afterRoot" });
  });

  it("explains broken markup", () => {
    expect(failureOf("<urlset><loc>1 < 2</loc></urlset>")).toMatchObject({ problem: "lessThan" });
    expect(failureOf("<urlset xmlns=http://a></urlset>")).toMatchObject({ problem: "attribute", name: "urlset" });
    expect(failureOf("<urlset><!-- x </urlset>")).toMatchObject({ problem: "comment" });
    expect(failureOf("<urlset><loc><![CDATA[x</loc></urlset>")).toMatchObject({ problem: "cdata" });
  });
});
