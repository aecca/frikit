export type SchemaKind = "Article" | "FAQPage" | "Product" | "LocalBusiness" | "WebSite";

export type SchemaInput = {
  kind: SchemaKind;
  name: string;
  description: string;
  url: string;
  image: string;
  author: string;
  datePublished: string;
  price: string;
  currency: string;
  phone: string;
  address: string;
  faqs: { question: string; answer: string }[];
};

export type RobotsInput = {
  sitemapUrl: string;
  disallowPaths: string[];
  allowPaths: string[];
  blockAiCrawlers: boolean;
  crawlDelay?: number;
};

const aiCrawlers = ["GPTBot", "ClaudeBot", "CCBot", "Google-Extended", "Bytespider"];

export function buildSchemaObject(input: SchemaInput): Record<string, unknown> {
  if (input.kind === "FAQPage") {
    return {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: input.faqs
        .filter((f) => f.question.trim() && f.answer.trim())
        .map((f) => ({
          "@type": "Question",
          name: f.question.trim(),
          acceptedAnswer: { "@type": "Answer", text: f.answer.trim() },
        })),
    };
  }
  if (input.kind === "Article") {
    return {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: input.name.trim(),
      description: input.description.trim(),
      ...(input.image.trim() ? { image: input.image.trim() } : {}),
      ...(input.url.trim() ? { mainEntityOfPage: input.url.trim() } : {}),
      ...(input.author.trim() ? { author: { "@type": "Person", name: input.author.trim() } } : {}),
      ...(input.datePublished.trim() ? { datePublished: input.datePublished.trim() } : {}),
    };
  }
  if (input.kind === "Product") {
    const price = Number(input.price.replace(/[^\d.]/g, ""));
    return {
      "@context": "https://schema.org",
      "@type": "Product",
      name: input.name.trim(),
      description: input.description.trim(),
      ...(input.image.trim() ? { image: input.image.trim() } : {}),
      offers: {
        "@type": "Offer",
        ...(input.url.trim() ? { url: input.url.trim() } : {}),
        priceCurrency: (input.currency.trim() || "USD").toUpperCase(),
        price: Number.isFinite(price) && price > 0 ? price : 0,
        availability: "https://schema.org/InStock",
      },
    };
  }
  if (input.kind === "LocalBusiness") {
    return {
      "@context": "https://schema.org",
      "@type": "LocalBusiness",
      name: input.name.trim(),
      description: input.description.trim(),
      ...(input.url.trim() ? { url: input.url.trim() } : {}),
      ...(input.image.trim() ? { image: input.image.trim() } : {}),
      ...(input.phone.trim() ? { telephone: input.phone.trim() } : {}),
      ...(input.address.trim() ? { address: { "@type": "PostalAddress", streetAddress: input.address.trim() } } : {}),
    };
  }
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: input.name.trim(),
    description: input.description.trim(),
    ...(input.url.trim() ? { url: input.url.trim() } : {}),
  };
}

export function buildSchemaJson(input: SchemaInput): string {
  return JSON.stringify(buildSchemaObject(input), null, 2);
}

export function buildSchemaScript(input: SchemaInput): string {
  return `<script type="application/ld+json">\n${buildSchemaJson(input)}\n</script>`;
}

export function buildRobotsTxt(input: RobotsInput): string {
  const lines: string[] = ["User-agent: *"];
  const allows = input.allowPaths.map((p) => p.trim()).filter(Boolean);
  const disallows = input.disallowPaths.map((p) => p.trim()).filter(Boolean);
  if (allows.length === 0 && disallows.length === 0) {
    lines.push("Allow: /");
  } else {
    for (const p of allows) lines.push(`Allow: ${p.startsWith("/") ? p : `/${p}`}`);
    for (const p of disallows) lines.push(`Disallow: ${p.startsWith("/") ? p : `/${p}`}`);
  }
  if (input.crawlDelay && input.crawlDelay > 0) lines.push(`Crawl-delay: ${Math.round(input.crawlDelay)}`);

  if (input.blockAiCrawlers) {
    lines.push("");
    for (const bot of aiCrawlers) {
      lines.push(`User-agent: ${bot}`);
      lines.push("Disallow: /");
      lines.push("");
    }
    lines.pop();
  }

  if (input.sitemapUrl.trim()) {
    lines.push("");
    lines.push(`Sitemap: ${input.sitemapUrl.trim()}`);
  }
  return `${lines.join("\n")}\n`;
}
