import { describe, expect, it } from "vitest";
import { formatSql, minifySql, sampleSql } from "./logic";

describe("sql-formatter logic", () => {
  it("formats clauses with uppercase keywords and indented SELECT columns", () => {
    const result = formatSql(sampleSql, { indent: 2, keywordCase: "upper" });
    expect(result).toContain("SELECT\n  u.id,\n  u.name,");
    expect(result).toContain("\nFROM users u\nLEFT JOIN orders o\n  ON o.user_id = u.id");
    expect(result).toContain("\nWHERE u.active = TRUE\n  AND o.created_at >= '2026-01-01'");
    expect(result).toContain("\nGROUP BY\n  u.id,\n  u.name");
    expect(result).toContain("\nLIMIT 25;");
  });

  it("supports lowercase keywords and preserves string literals", () => {
    const query = "SELECT name FROM users WHERE note = 'SELECT FROM WHERE';";
    const formatted = formatSql(query, { indent: 2, keywordCase: "lower" });
    expect(formatted).toContain("select\n  name\nfrom users");
    expect(formatted).toContain("'SELECT FROM WHERE'");
  });

  it("minifies SQL and removes comments cleanly", () => {
    const query = "-- header\nSELECT id, name /* inline */ FROM users WHERE active = true;";
    expect(minifySql(query, "upper")).toBe("SELECT id, name FROM users WHERE active = TRUE;");
  });
});
