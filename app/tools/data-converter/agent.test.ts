import { describe, expect, it } from "vitest";
import es from "~/i18n/es";
import { agentTools } from "./agent";

const [convertTool] = agentTools("es", es);
const run = (input: Record<string, unknown>) => convertTool.run(input, new AbortController().signal);

describe("data-converter agent tools", () => {
  it("converts JSON to YAML and TOML and auto-detects input format", () => {
    expect(convertTool.readOnly).toBe(true);
    const toYaml = run({ text: '{"app":"frikit","port":3000}', to: "yaml" });
    expect(toYaml).toMatchObject({ ok: true, from: "json", to: "yaml" });
    expect((toYaml as { output: string }).output).toContain("app: frikit");

    const toJson = run({ text: 'name = "frikit"\nport = 8080\n', to: "json" });
    expect(toJson).toEqual({ ok: true, from: "toml", to: "json", output: '{\n  "name": "frikit",\n  "port": 8080\n}' });
  });

  it("returns clean validation errors on invalid arguments", () => {
    expect(run({})).toEqual({ error: "Pass the source text in text, as a string." });
    expect(run({ text: "a: 1", to: "xml" })).toEqual({ error: 'Set to to "json", "yaml", or "toml".' });
  });
});
