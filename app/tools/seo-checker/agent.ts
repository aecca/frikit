import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import { describeJsonError } from "~/lib/json-problems";
import { formatNumber, numberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { auditPage, type FindingFormat, looksLikeHtml, topicOf } from "./logic";
import { parsePage } from "./page";

function formatFor(lang: Lang, messages: Messages): FindingFormat {
  const locale = numberLocale(lang);
  const list = new Intl.ListFormat(lang, { type: "conjunction" });
  const either = new Intl.ListFormat(lang, { type: "disjunction" });
  return {
    number: (value) => formatNumber(value, locale),
    list: (items) => list.format(items),
    either: (items) => either.format(items),
    json: (error) => describeJsonError(messages.jsonProblems, error),
  };
}

export function agentTools(lang: Lang, messages: Messages): AgentTool[] {
  const t = messages.tools["seo-checker"].ui;
  return [
    {
      name: "check_page_seo",
      description:
        "Audits the on-page SEO of an HTML document, like this page, without loading anything from the network: robots meta, title and meta description against Google's approximate desktop widths (600 px of 20 px Arial for the title, 920 px of 14 px Arial for the description), H1 count, heading order (an accessibility note, not a ranking issue), canonical, Open Graph and Twitter tags, JSON-LD syntax plus Google's required and recommended properties for Product (with Offer, AggregateRating and Review), FAQPage, Article, BreadcrumbList, Organization, LocalBusiness and Event, lang and hreflang codes, images without alt, internal and external links, and viewport. Pass the page URL to compare it with the canonical and hreflang tags and to tell internal links from external ones. Returns { findings: [{ id, severity, topic, message, examples }] } sorted from errors to warnings, passed checks and notes; severity is error, warning, ok or info, and topic and message are written in the page's language.",
      input: {
        type: "object",
        properties: {
          html: { type: "string", description: "The full HTML source of the page, as in view-source." },
          url: { type: "string", description: "The page's own URL, like https://example.com/page." },
        },
        required: ["html"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.html !== "string" || !looksLikeHtml(input.html)) return { error: "Send html with the HTML source of the page, not its URL." };
        if (input.url !== undefined && typeof input.url !== "string") return { error: "Send url as a string, or leave it out." };
        const format = formatFor(lang, messages);
        const findings = auditPage(parsePage(input.html), input.url ?? "");
        return {
          findings: findings.map((finding) => ({
            id: finding.id,
            severity: finding.severity,
            topic: t.topics[topicOf[finding.id]],
            message: t.findings[finding.id](finding, format),
            ...(finding.examples ? { examples: finding.examples } : {}),
          })),
        };
      },
    },
  ];
}
