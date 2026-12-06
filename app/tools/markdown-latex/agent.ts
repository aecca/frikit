import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { buildPrintableHtml, renderMarkdownLatex } from "./logic";

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "render_markdown_latex",
      description:
        "Converts Markdown with inline ($...$) and block ($$...$$) LaTeX math into sanitized HTML using KaTeX. Set standalone=true to wrap in a full printable HTML document. Returns { html }.",
      input: {
        type: "object",
        properties: {
          markdown: { type: "string", description: "Markdown source with optional LaTeX formulas." },
          standalone: { type: "boolean", default: false, description: "Wrap output in a full printable HTML document." },
          title: { type: "string", description: "Document title when standalone is true." },
        },
        required: ["markdown"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.markdown !== "string") return { error: "Pass the Markdown text in markdown, as a string." };
        const body = renderMarkdownLatex(input.markdown);
        if (input.standalone === true) {
          const title = typeof input.title === "string" && input.title.trim() ? input.title.trim() : "Document";
          return { html: buildPrintableHtml(title, body) };
        }
        return { html: body };
      },
    },
  ];
}
