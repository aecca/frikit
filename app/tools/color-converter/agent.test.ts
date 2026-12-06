import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [convert, check] = agentTools("es");

function run(tool: typeof convert, input: Record<string, unknown>) {
  return tool.run(input, new AbortController().signal) as Record<string, unknown>;
}

describe("color agent tools", () => {
  it("are two read-only tools with schemas", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["convert_color", "check_contrast"]);
    expect(convert.readOnly && check.readOnly).toBe(true);
    expect(convert.input).toMatchObject({ type: "object", required: ["color"] });
    expect(check.input).toMatchObject({ type: "object", required: ["foreground", "background"] });
  });

  it("converts a color to every format", () => {
    expect(run(convert, { color: "rgb(15 118 110 / 50%)" })).toEqual({
      hex: "#0f766e80",
      rgb: "rgba(15, 118, 110, 0.5)",
      hsl: "hsla(175.3, 77.4%, 26.1%, 0.5)",
      oklch: "oklch(51.09% 0.0861 186.39 / 0.5)",
      alpha: 0.5,
      inGamut: true,
    });
    expect(run(convert, { color: "oklch(70% 0.4 145)" })).toMatchObject({ oklch: "oklch(70% 0.4 145)", inGamut: false });
  });

  it("checks contrast against WCAG", () => {
    expect(run(check, { foreground: "#767676", background: "white" }).error).toContain("background");
    expect(run(check, { foreground: "#767676", background: "#fff" })).toEqual({
      ratio: 4.54,
      aa: { normalText: true, largeText: true },
      aaa: { normalText: false, largeText: true },
    });
  });

  it("explains bad input instead of failing", () => {
    expect(run(convert, {}).error).toContain("#0f766e");
    expect(run(convert, { color: 123 }).error).toContain("color");
    expect(run(convert, { color: "red" }).error).toContain("names");
    expect(run(check, { foreground: "#000" }).error).toContain("background");
    expect(run(check, { foreground: "nope", background: "#fff" }).error).toContain("foreground");
  });
});
