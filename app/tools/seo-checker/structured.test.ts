import { describe, expect, it } from "vitest";
import type { Finding } from "./logic";
import { structuredFindings } from "./structured";

const today = "2026-12-07";
const context = "https://schema.org";

function check(...blocks: unknown[]) {
  return structuredFindings(
    blocks.map((block) => (typeof block === "string" ? block : JSON.stringify(block))),
    today,
  );
}

function pick(findings: Finding[], id: Finding["id"]) {
  return findings.filter((finding) => finding.id === id);
}

describe("structuredFindings", () => {
  it("says a product without offers, reviews or rating can't be a rich result, and FAQ results are limited", () => {
    const findings = check(
      { "@context": context, "@type": "Product", name: "Trípode X" },
      { "@context": context, "@type": "FAQPage", mainEntity: [] },
    );
    expect(findings).toEqual([
      { id: "jsonLdOneOf", severity: "error", other: "Product", text: "Trípode X", items: ["offers", "review", "aggregateRating"] },
      { id: "jsonLdRecommended", severity: "warning", other: "Product", text: "Trípode X", count: 1, items: ["image"] },
      { id: "jsonLdMissing", severity: "error", other: "FAQPage", text: "", count: 1, items: ["mainEntity"] },
      { id: "jsonLdFaq", severity: "info", other: "FAQPage", text: "" },
    ]);
  });

  it("passes a complete product and lists what it found", () => {
    const findings = check({
      "@context": context,
      "@type": "Product",
      name: "Zapatilla Ruta",
      image: ["https://ejemplo.com/a.jpg"],
      offers: { "@type": "AggregateOffer", lowPrice: 99, highPrice: "199.90", priceCurrency: "USD", offerCount: 3 },
      aggregateRating: { "@type": "AggregateRating", ratingValue: "4.6", reviewCount: "89" },
      review: [{ "@type": "Review", author: { "@type": "Person", name: "Ana" }, reviewRating: { "@type": "Rating", ratingValue: 5 }, datePublished: "2026-11-02" }],
    });
    expect(findings).toEqual([{ id: "jsonLdGood", severity: "ok", count: 1, items: ["Product"] }]);
  });

  it("explains values Google can't read and prices that expired", () => {
    const [values, expired, recommended] = check({
      "@context": context,
      "@type": "Product",
      name: "Mochila",
      image: "https://ejemplo.com/m.jpg",
      offers: [
        { "@type": "Offer", price: "S/ 1,299.90", priceCurrency: "soles", availability: "En stock" },
        { "@type": "Offer", price: 120, priceCurrency: "PEN", priceValidUntil: "2026-01-31" },
      ],
      aggregateRating: { "@type": "AggregateRating", ratingValue: "4,5", ratingCount: 0 },
    });
    expect(values).toEqual({
      id: "jsonLdValues",
      severity: "error",
      other: "Product",
      text: "Mochila",
      count: 5,
      kinds: ["price", "currency", "availability", "number"],
      examples: [
        'offers.price: "S/ 1,299.90"',
        'offers.priceCurrency: "soles"',
        'offers.availability: "En stock"',
        'aggregateRating.ratingValue: "4,5"',
        "aggregateRating.ratingCount: 0",
      ],
    });
    expect(expired).toMatchObject({ id: "jsonLdExpired", severity: "warning", items: ["2026-01-31"] });
    expect(recommended).toMatchObject({ id: "jsonLdRecommended", items: ["offers.availability"] });
  });

  it("checks offers, ratings and reviews field by field", () => {
    const findings = check({
      "@context": context,
      "@type": "Product",
      name: "Lente",
      image: "https://ejemplo.com/l.jpg",
      offers: { "@type": "Offer", availability: "InStock" },
      aggregateRating: { "@type": "AggregateRating", ratingValue: 4 },
      review: { "@type": "Review", author: { "@type": "Person" } },
    });
    expect(pick(findings, "jsonLdMissing")).toEqual([
      { id: "jsonLdMissing", severity: "error", other: "Product", text: "Lente", count: 3, items: ["offers.price", "review.author.name", "review.reviewRating"] },
    ]);
    expect(pick(findings, "jsonLdOneOf")).toMatchObject([{ items: ["aggregateRating.ratingCount", "aggregateRating.reviewCount"] }]);
    expect(pick(findings, "jsonLdRecommended")).toMatchObject([{ items: ["offers.priceCurrency", "review.datePublished"] }]);
    expect(pick(findings, "jsonLdGood")).toEqual([]);
  });

  it("checks every question of an FAQ", () => {
    const findings = check({
      "@context": context,
      "@type": "FAQPage",
      mainEntity: [
        { "@type": "Question", name: "¿Hacen envíos?", acceptedAnswer: { "@type": "Answer", text: "Sí, a todo el país." } },
        { "@type": "Question", name: "", acceptedAnswer: { "@type": "Answer" } },
        { "@type": "Question", name: "¿Puedo cambiarlo?" },
      ],
    });
    expect(pick(findings, "jsonLdMissing")).toMatchObject([{ count: 3, items: ["mainEntity.name", "mainEntity.acceptedAnswer.text", "mainEntity.acceptedAnswer"] }]);
    expect(pick(findings, "jsonLdFaq")).toHaveLength(1);
    expect(findings.flatMap((finding) => finding.items ?? [])).not.toContain("Question");
  });

  it("follows @graph, nested entities and @id references like Yoast and Shopify write them", () => {
    const findings = check({
      "@context": context,
      "@graph": [
        { "@type": "WebPage", "@id": "https://ejemplo.com/blog/a#webpage", breadcrumb: { "@id": "https://ejemplo.com/blog/a#breadcrumb" }, mainEntity: { "@type": "Product", name: "Funda", offers: { "@type": "Offer", price: "25.00", priceCurrency: "PEN", availability: "https://schema.org/InStock" }, image: "https://ejemplo.com/f.jpg" } },
        {
          "@type": "BreadcrumbList",
          "@id": "https://ejemplo.com/blog/a#breadcrumb",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Inicio", item: "https://ejemplo.com/" },
            { "@type": "ListItem", position: 2, name: "Blog", item: { "@id": "https://ejemplo.com/blog", name: "Blog" } },
            { "@type": "ListItem", position: 3, name: "Cómo elegir una funda" },
          ],
        },
        {
          "@type": "BlogPosting",
          headline: "Cómo elegir una funda",
          image: "https://ejemplo.com/f.jpg",
          datePublished: "2026-11-30T09:00:00-05:00",
          dateModified: "2026-12-01",
          author: { "@id": "https://ejemplo.com/#ana" },
        },
        { "@type": "Person", "@id": "https://ejemplo.com/#ana", name: "Ana" },
      ],
    });
    expect(findings).toEqual([
      { id: "jsonLdGood", severity: "ok", count: 3, items: ["Product", "BreadcrumbList", "BlogPosting"] },
      { id: "jsonLdOther", severity: "info", count: 2, items: ["WebPage", "Person"] },
    ]);
  });

  it("checks breadcrumbs item by item", () => {
    const findings = check({
      "@context": context,
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: "uno", name: "Inicio" },
        { "@type": "ListItem", position: 2 },
      ],
    });
    expect(pick(findings, "jsonLdMissing")).toMatchObject([{ items: ["itemListElement.item", "itemListElement.name"] }]);
    expect(pick(findings, "jsonLdValues")).toMatchObject([{ kinds: ["number"], examples: ['itemListElement.position: "uno"'] }]);
  });

  it("checks local businesses without asking for an organization logo", () => {
    const findings = check({
      "@context": context,
      "@type": "Restaurant",
      name: "La Picantería",
      address: { "@type": "PostalAddress", streetAddress: "Av. Grau 123", addressLocality: "Lima" },
      geo: { "@type": "GeoCoordinates", latitude: "-12,05", longitude: -77.04 },
      openingHours: "Mo-Su 12:00-22:00",
    });
    expect(findings).toEqual([
      { id: "jsonLdValues", severity: "error", other: "Restaurant", text: "La Picantería", count: 1, kinds: ["number"], examples: ['geo.latitude: "-12,05"'] },
      { id: "jsonLdRecommended", severity: "warning", other: "Restaurant", text: "La Picantería", count: 3, items: ["address.addressCountry", "telephone", "url"] },
    ]);
    expect(pick(check({ "@context": context, "@type": "Store", name: "Tienda" }), "jsonLdMissing")).toMatchObject([{ items: ["address"] }]);
  });

  it("checks organizations and articles as recommendations only", () => {
    const findings = check({ "@context": context, "@type": "Organization", name: "Tienda Ejemplo" }, { "@context": context, "@type": "NewsArticle", headline: "Abrimos en Arequipa", author: "Redacción" });
    expect(findings).toEqual([
      { id: "jsonLdRecommended", severity: "warning", other: "Organization", text: "Tienda Ejemplo", count: 2, items: ["url", "logo"] },
      { id: "jsonLdRecommended", severity: "warning", other: "NewsArticle", text: "Abrimos en Arequipa", count: 3, items: ["image", "datePublished", "dateModified"] },
      { id: "jsonLdGood", severity: "ok", count: 2, items: ["Organization", "NewsArticle"] },
    ]);
  });

  it("checks events in a place and online", () => {
    const place = check({
      "@context": context,
      "@type": "MusicEvent",
      name: "Concierto",
      startDate: "31/12/2026 20:00",
      location: { "@type": "Place", name: "Estadio" },
    });
    expect(pick(place, "jsonLdMissing")).toMatchObject([{ items: ["location.address"] }]);
    expect(pick(place, "jsonLdValues")).toMatchObject([{ kinds: ["date"], examples: ['startDate: "31/12/2026 20:00"'] }]);
    const online = check({
      "@context": context,
      "@type": "Event",
      name: "Taller",
      startDate: "2026-12-20T19:00-05:00",
      endDate: "2026-12-20T21:00-05:00",
      location: { "@type": "VirtualLocation", url: "https://ejemplo.com/taller" },
      description: "Taller de fotografía",
      image: "https://ejemplo.com/t.jpg",
      offers: { "@type": "Offer", price: 0, priceCurrency: "PEN" },
      organizer: { "@type": "Organization", name: "Tienda" },
      performer: { "@type": "Person", name: "Ana" },
      eventStatus: "https://schema.org/EventScheduled",
    });
    expect(online).toEqual([{ id: "jsonLdGood", severity: "ok", count: 1, items: ["Event"] }]);
    expect(pick(check({ "@context": context, "@type": "Event", name: "Feria" }), "jsonLdMissing")).toMatchObject([{ items: ["startDate", "location"] }]);
  });

  it("asks for @context and @type, and points at broken blocks", () => {
    const findings = check({ "@type": "Organization", name: "A", url: "https://a.com", logo: "https://a.com/l.png" }, { "@context": context, name: "Sin tipo" }, '{"@type": "Product",}');
    expect(findings.map((finding) => [finding.id, finding.count])).toEqual([
      ["jsonLdContext", 1],
      ["jsonLdNoType", 2],
      ["jsonLdInvalid", 3],
      ["jsonLdGood", 1],
    ]);
    expect(check()).toEqual([{ id: "jsonLdNone", severity: "info" }]);
    expect(check("   ")).toEqual([{ id: "jsonLdNone", severity: "info" }]);
  });

  it("accepts schema.org written as a prefix or a full URL", () => {
    expect(check({ "@context": { "@vocab": "http://schema.org/" }, "@type": "schema:Organization", name: "A", url: "https://a.com", logo: "https://a.com/l.png" })).toEqual([
      { id: "jsonLdGood", severity: "ok", count: 1, items: ["Organization"] },
    ]);
  });
});
