import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { buildSeoHeadHtml, descriptionStatus, titleStatus } from "./logic";

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "generate_seo_meta",
      description:
        "Audits page title and meta description length/pixel width for Google SERP and builds escaped HTML <title>, canonical, Open Graph, and Twitter Card tags. Returns { title, description, html }.",
      input: {
        type: "object",
        properties: {
          title: { type: "string", description: "Page <title>." },
          description: { type: "string", description: "Meta description." },
          url: { type: "string", description: "Canonical URL." },
          site_name: { type: "string", description: "Optional og:site_name." },
          image_url: { type: "string", description: "Optional OG/Twitter preview image URL." },
        },
        required: ["title", "description", "url"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.title !== "string" || typeof input.description !== "string" || typeof input.url !== "string") {
          return { error: "Pass title, description, and url as strings." };
        }
        return {
          title: titleStatus(input.title),
          description: descriptionStatus(input.description),
          html: buildSeoHeadHtml({
            title: input.title,
            description: input.description,
            url: input.url,
            siteName: typeof input.site_name === "string" ? input.site_name : "",
            imageUrl: typeof input.image_url === "string" ? input.image_url : "",
            twitterCard: "summary_large_image",
            robots: "index, follow",
          }),
        };
      },
    },
  ];
}
