import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { formatSql, minifySql, type SqlCase } from "./logic";

function asCase(value: unknown): SqlCase | undefined {
  if (value === undefined) return "upper";
  return value === "upper" || value === "lower" ? value : undefined;
}

export function agentTools(_lang: Lang, _messages: Messages): AgentTool[] {
  return [
    {
      name: "format_sql",
      description:
        "Formats and indents a SQL query, normalizing keyword casing while preserving strings and comments. Returns { sql }.",
      input: {
        type: "object",
        properties: {
          sql: { type: "string", description: "The SQL query text." },
          indent: { enum: [2, 4], default: 2, description: "Number of spaces per indent level." },
          keyword_case: { enum: ["upper", "lower"], default: "upper", description: "Keyword casing." },
        },
        required: ["sql"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.sql !== "string") return { error: "Pass the SQL query in sql, as a string." };
        const keywordCase = asCase(input.keyword_case);
        if (!keywordCase) return { error: 'Set keyword_case to "upper" or "lower".' };
        const indent = input.indent === undefined ? 2 : input.indent === 2 || input.indent === 4 ? input.indent : null;
        if (indent === null) return { error: "Set indent to 2 or 4, or leave it out." };
        return { sql: formatSql(input.sql, { indent, keywordCase }) };
      },
    },
    {
      name: "minify_sql",
      description: "Minifies a SQL query onto a single line, stripping comments and collapsing whitespace. Returns { sql }.",
      input: {
        type: "object",
        properties: {
          sql: { type: "string", description: "The SQL query text." },
          keyword_case: { enum: ["upper", "lower"], default: "upper", description: "Keyword casing." },
        },
        required: ["sql"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.sql !== "string") return { error: "Pass the SQL query in sql, as a string." };
        const keywordCase = asCase(input.keyword_case);
        if (!keywordCase) return { error: 'Set keyword_case to "upper" or "lower".' };
        return { sql: minifySql(input.sql, keywordCase) };
      },
    },
  ];
}
