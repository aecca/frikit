import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { draw, standaloneSvg } from "./render";
import { isThemeId, themeBackground, themeIds, themeVariables } from "./themes";

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "draw_mermaid_diagram",
      description:
        "Draw a Mermaid diagram as a standalone SVG, or report where its syntax breaks. Also takes Markdown with a mermaid block, or SQL CREATE TABLE statements, which become an entity relationship diagram.",
      input: {
        type: "object",
        properties: {
          code: { type: "string", description: "Mermaid code such as 'flowchart LR\\n  A --> B', Markdown with a mermaid block, or SQL CREATE TABLE statements." },
          theme: { type: "string", enum: [...themeIds], description: "Colors of the SVG. Defaults to light." },
          transparent: { type: "boolean", description: "Leave the background transparent." },
        },
        required: ["code"],
      },
      readOnly: true,
      run: async (input) => {
        const code = typeof input.code === "string" ? input.code : "";
        if (!code.trim()) return { error: "Send Mermaid code." };
        const theme = isThemeId(input.theme) ? input.theme : "light";
        const outcome = await draw(code);
        if ("problem" in outcome) {
          const { problem } = outcome;
          if (problem.kind === "syntax" || problem.kind === "meaning") {
            return { error: problem.kind === "syntax" ? "syntax error" : "invalid diagram", line: problem.line, column: problem.column, snippet: problem.snippet, detail: problem.detail };
          }
          return {
            error: {
              unknown: "unknown diagram type; the first line must name it, such as flowchart, sequenceDiagram or erDiagram",
              size: "the diagram is too large",
              noTables: "no complete CREATE TABLE statement found",
              failed: "the diagram could not be drawn",
            }[problem.kind],
          };
        }
        const { drawing } = outcome;
        return {
          type: drawing.type,
          width: drawing.width,
          height: drawing.height,
          ...(drawing.source.from === "sql" ? { mermaid: drawing.source.code } : {}),
          svg: standaloneSvg(drawing.svg, themeVariables(theme), input.transparent === true ? null : themeBackground(theme)),
        };
      },
    },
  ];
}
