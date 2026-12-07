import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { buildUtmUrl, utmFields, type UtmValues } from "./logic";

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string");
}

function valuesOf(input: Record<string, unknown>): UtmValues | { error: string } {
  const values: UtmValues = { source: "", medium: "", campaign: "", term: "", content: "" };
  for (const field of utmFields) {
    const value = input[field];
    if (value === undefined) continue;
    if (typeof value !== "string") return { error: `Send ${field} as a string, or leave it out.` };
    values[field] = value;
  }
  return values;
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "build_utm_links",
      description:
        "Adds campaign parameters for Google Analytics and other analytics tools (utm_source, utm_medium, utm_campaign, utm_term and utm_content) to one or more links, like this page. Keeps the link's own query parameters and #fragment, replaces UTM parameters it already had, and adds https:// when the protocol is missing. By default each value is lowercased and its spaces become underscores, so reports don't split one campaign in two; set clean to false to keep values as written. Returns { links: [{ url, link }] } in the same order, where link is null when url is not a web link.",
      input: {
        type: "object",
        properties: {
          urls: { type: "array", items: { type: "string" }, description: "The links to tag, like https://example.com/sale." },
          source: { type: "string", description: "utm_source: where the visit comes from, like google, newsletter or facebook." },
          medium: { type: "string", description: "utm_medium: the kind of channel, like cpc, email or social." },
          campaign: { type: "string", description: "utm_campaign: the campaign name, like summer_sale." },
          term: { type: "string", description: "utm_term: the paid keyword, if any." },
          content: { type: "string", description: "utm_content: what tells apart two links in the same ad or email, like blue_banner." },
          clean: { type: "boolean", default: true, description: "Lowercase the values and turn spaces into underscores." },
        },
        required: ["urls", "source"],
      },
      readOnly: true,
      run: (input) => {
        if (!isTextList(input.urls)) return { error: "Send urls as a list with at least one link." };
        const values = valuesOf(input);
        if ("error" in values) return values;
        if (!values.source.trim()) return { error: "Send source, like google or newsletter: it is the one parameter every link needs." };
        const clean = input.clean ?? true;
        if (typeof clean !== "boolean") return { error: "Set clean to true or false, or leave it out." };
        return { links: input.urls.map((url) => ({ url, link: buildUtmUrl(url, values, clean) })) };
      },
    },
  ];
}
