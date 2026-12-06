import { describe, expect, it } from "vitest";
import es from "~/i18n/es";
import { agentTools } from "./agent";

const tools = agentTools("es", es);
const run = (name: string, input: Record<string, unknown>) => {
  const found = tools.find((tool) => tool.name === name);
  if (!found) throw new Error(`Missing ${name}`);
  return found.run(input, new AbortController().signal);
};

describe("sql-formatter agent tools", () => {
  it("formats and minifies SQL queries cleanly", () => {
    expect(tools.map((tool) => tool.name)).toEqual(["format_sql", "minify_sql"]);
    const formatted = run("format_sql", { sql: "select id, name from users where active = true;", indent: 2 }) as { sql: string };
    expect(formatted.sql).toContain("SELECT\n  id,\n  name\nFROM users");

    const minified = run("minify_sql", { sql: "-- note\nSELECT id\nFROM users;", keyword_case: "lower" });
    expect(minified).toEqual({ sql: "select id from users;" });
  });

  it("rejects invalid arguments cleanly", () => {
    expect(run("format_sql", {})).toEqual({ error: "Pass the SQL query in sql, as a string." });
    expect(run("format_sql", { sql: "SELECT 1", indent: 3 })).toEqual({ error: "Set indent to 2 or 4, or leave it out." });
  });
});
