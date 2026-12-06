import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { buildRobotsTxt, buildSchemaJson, buildSchemaScript, type SchemaKind } from "./logic";

const kinds = new Set<SchemaKind>(["Article", "FAQPage", "Product", "LocalBusiness", "WebSite"]);

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "generate_schema_jsonld",
      description: "Generates valid Schema.org JSON-LD (Article, FAQPage, Product, LocalBusiness, or WebSite). Returns { json, script }.",
      input: {
        type: "object",
        properties: {
          kind: { enum: ["Article", "FAQPage", "Product", "LocalBusiness", "WebSite"] },
          name: { type: "string" },
          description: { type: "string" },
          url: { type: "string" },
          faqs: {
            type: "array",
            items: { type: "object", properties: { question: { type: "string" }, answer: { type: "string" } } },
          },
        },
        required: ["kind"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.kind !== "string" || !kinds.has(input.kind as SchemaKind)) {
          return { error: "Set kind to Article, FAQPage, Product, LocalBusiness, or WebSite." };
        }
        const rawFaqs = Array.isArray(input.faqs) ? input.faqs : [];
        const faqs = rawFaqs
          .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
          .map((item) => ({ question: String(item.question ?? ""), answer: String(item.answer ?? "") }));
        const payload = {
          kind: input.kind as SchemaKind,
          name: String(input.name ?? ""),
          description: String(input.description ?? ""),
          url: String(input.url ?? ""),
          image: String(input.image ?? ""),
          author: String(input.author ?? ""),
          datePublished: String(input.datePublished ?? ""),
          price: String(input.price ?? ""),
          currency: String(input.currency ?? "USD"),
          phone: String(input.phone ?? ""),
          address: String(input.address ?? ""),
          faqs,
        };
        return { json: buildSchemaJson(payload), script: buildSchemaScript(payload) };
      },
    },
    {
      name: "generate_robots_txt",
      description: "Generates a clean robots.txt file with Allow/Disallow paths, optional AI crawler blocking, and Sitemap URL. Returns { robots_txt }.",
      input: {
        type: "object",
        properties: {
          sitemap_url: { type: "string" },
          disallow: { type: "array", items: { type: "string" } },
          block_ai_crawlers: { type: "boolean", default: false },
        },
      },
      readOnly: true,
      run: (input) => ({
        robots_txt: buildRobotsTxt({
          sitemapUrl: typeof input.sitemap_url === "string" ? input.sitemap_url : "",
          allowPaths: ["/"],
          disallowPaths: Array.isArray(input.disallow) ? input.disallow.map(String) : [],
          blockAiCrawlers: input.block_ai_crawlers === true,
        }),
      }),
    },
  ];
}
