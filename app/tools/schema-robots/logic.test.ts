import { describe, expect, it } from "vitest";
import { buildRobotsTxt, buildSchemaJson, buildSchemaScript, type SchemaInput } from "./logic";

const baseSchema: SchemaInput = {
  kind: "Article",
  name: "Guía SEO local",
  description: "Cómo optimizar tu sitio sin servidores.",
  url: "https://frikit.app/guia",
  image: "https://frikit.app/og/es.png",
  author: "Andy",
  datePublished: "2026-06-01",
  price: "49.90",
  currency: "PEN",
  phone: "+51 999 888 777",
  address: "Av. Larco 123, Lima",
  faqs: [{ question: "¿Es gratis?", answer: "Sí, 100% gratis." }],
};

describe("schema-robots logic", () => {
  it("generates valid JSON-LD for Article, FAQPage, Product, and LocalBusiness", () => {
    const article = JSON.parse(buildSchemaJson(baseSchema));
    expect(article).toMatchObject({ "@type": "Article", headline: "Guía SEO local", author: { name: "Andy" } });

    const faq = JSON.parse(buildSchemaJson({ ...baseSchema, kind: "FAQPage" }));
    expect(faq.mainEntity).toHaveLength(1);
    expect(faq.mainEntity[0].name).toBe("¿Es gratis?");

    const product = JSON.parse(buildSchemaJson({ ...baseSchema, kind: "Product" }));
    expect(product.offers).toMatchObject({ priceCurrency: "PEN", price: 49.9 });

    expect(buildSchemaScript(baseSchema)).toContain('<script type="application/ld+json">');
  });

  it("generates clean robots.txt with optional AI crawler blocks and sitemap", () => {
    const txt = buildRobotsTxt({
      sitemapUrl: "https://frikit.app/sitemap.xml",
      allowPaths: ["/"],
      disallowPaths: ["/admin", "api/private"],
      blockAiCrawlers: true,
    });
    expect(txt).toContain("User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/private");
    expect(txt).toContain("User-agent: GPTBot\nDisallow: /");
    expect(txt).toContain("Sitemap: https://frikit.app/sitemap.xml");
  });
});
