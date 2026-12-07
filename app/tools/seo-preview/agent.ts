import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { serpFit, serpRules, type SerpPart } from "~/lib/serp";
import { absoluteUrl, buildSeoHeadHtml } from "./logic";

function measure(part: SerpPart, text: string) {
  const { chars, pixels, status, shown } = serpFit(part, text);
  return { chars, pixels, limit: serpRules[part].pixels, status, shown };
}

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "generate_seo_meta",
      description:
        "Measures a page title and meta description against Google's approximate desktop widths (600 px of 20 px Arial for the title, 920 px of 14 px Arial for the description) and builds escaped <title>, description, canonical, Open Graph and X card tags. Returns { title, description, html }; title and description are { chars, pixels, limit, status, shown }, where status is empty, short, good or long and shown is the text as Google would show it on desktop, cut with \" ...\" when it doesn't fit. Google sometimes rewrites titles and descriptions, so these widths are an estimate.",
      input: {
        type: "object",
        properties: {
          title: { type: "string", description: "Page <title>." },
          description: { type: "string", description: "Meta description." },
          url: { type: "string", description: "Canonical URL, like https://example.com/page. A bare domain gets https://." },
          site_name: { type: "string", description: "Optional og:site_name." },
          image_url: { type: "string", description: "Optional full URL of the image for Open Graph and X." },
        },
        required: ["title", "description", "url"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.title !== "string" || typeof input.description !== "string" || typeof input.url !== "string") {
          return { error: "Pass title, description, and url as strings." };
        }
        if (!absoluteUrl(input.url)) return { error: "Pass url as a full web address, like https://example.com/page." };
        const imageUrl = typeof input.image_url === "string" ? input.image_url : "";
        if (imageUrl.trim() && !absoluteUrl(imageUrl)) return { error: "Pass image_url as a full web address, like https://example.com/image.jpg." };
        return {
          title: measure("title", input.title),
          description: measure("description", input.description),
          html: buildSeoHeadHtml({
            title: input.title,
            description: input.description,
            url: input.url,
            siteName: typeof input.site_name === "string" ? input.site_name : "",
            imageUrl,
            twitterCard: "summary_large_image",
            robots: "index, follow",
          }),
        };
      },
    },
  ];
}
