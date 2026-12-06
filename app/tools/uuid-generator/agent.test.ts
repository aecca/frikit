import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [generate] = agentTools("es");

function run(input: Record<string, unknown>) {
  return generate.run(input, new AbortController().signal) as { version?: string; uuids?: string[]; error?: string };
}

describe("generate_uuids", () => {
  it("is one read-only tool with a schema", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["generate_uuids"]);
    expect(generate.readOnly).toBe(true);
    expect(generate.input).toMatchObject({ type: "object" });
  });

  it("makes one v4 UUID by default", () => {
    const result = run({});
    expect(result.version).toBe("v4");
    expect(result.uuids).toHaveLength(1);
    expect(result.uuids?.[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("makes many v7 UUIDs in order, formatted as asked", () => {
    const result = run({ version: "v7", count: 1000, uppercase: true, hyphens: false });
    expect(result.uuids).toHaveLength(1000);
    for (const uuid of result.uuids ?? []) expect(uuid).toMatch(/^[0-9A-F]{12}7[0-9A-F]{3}[89AB][0-9A-F]{15}$/);
    expect([...(result.uuids ?? [])].sort()).toEqual(result.uuids);
  });

  it("explains bad input instead of failing", () => {
    expect(run({ version: "v1" }).error).toContain("v4");
    expect(run({ count: 0 }).error).toContain("1000");
    expect(run({ count: 1001 }).error).toContain("1000");
    expect(run({ count: 2.5 }).error).toContain("whole number");
    expect(run({ count: "10" }).error).toContain("whole number");
    expect(run({ uppercase: "yes" }).error).toContain("uppercase");
    expect(run({ hyphens: 0 }).error).toContain("hyphens");
  });
});
