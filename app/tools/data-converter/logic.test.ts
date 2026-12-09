import { describe, expect, it } from "vitest";
import { convertData, convertText, detectFormat, parseToml, parseYaml } from "./logic";

describe("data-converter logic", () => {
  it("converts JSON -> YAML -> TOML -> JSON preserving nested objects and arrays", () => {
    const sample = {
      name: "frikit",
      version: 2,
      offline: true,
      tags: ["pdf", "images", "data"],
      server: { host: "localhost", port: 5173 },
      servers: [
        { name: "alpha", weight: 10 },
        { name: "beta", weight: 20 },
      ],
    };

    const toYaml = convertData(JSON.stringify(sample), "json", "yaml");
    expect(toYaml.ok).toBe(true);
    if (!toYaml.ok) return;
    expect(parseYaml(toYaml.output)).toEqual(sample);

    const toToml = convertData(toYaml.output, "yaml", "toml");
    expect(toToml.ok).toBe(true);
    if (!toToml.ok) return;
    expect(toToml.output).toContain("[server]");
    expect(toToml.output).toContain("[[servers]]");
    expect(parseToml(toToml.output)).toEqual(sample);

    const backToJson = convertData(toToml.output, "toml", "json");
    expect(backToJson.ok).toBe(true);
    if (!backToJson.ok) return;
    expect(JSON.parse(backToJson.output)).toEqual(sample);
  });

  it("auto-detects JSON, YAML, and TOML inputs", () => {
    expect(detectFormat('{"ok": true}')).toBe("json");
    expect(detectFormat('[package]\nname = "frikit"\n')).toBe("toml");
    expect(detectFormat("name: frikit\nports:\n  - 80\n  - 443\n")).toBe("yaml");
  });

  it("reports clear errors on invalid input and non-object TOML roots", () => {
    expect(convertData("{bad json", "json", "yaml").ok).toBe(false);
    expect(convertData("[1, 2, 3]", "json", "toml").ok).toBe(false);
  });
});

describe("convertText", () => {
  it("detects the source and never converts a format into itself", () => {
    expect(convertText('{"a": 1}', null, "json")).toEqual({ from: "json", to: "yaml", result: { ok: true, output: "a: 1" } });
    expect(convertText("a = 1", null, "json")).toEqual({ from: "toml", to: "json", result: { ok: true, output: '{\n  "a": 1\n}' } });
  });

  it("keeps the chosen source format", () => {
    expect(convertText("a: 1", "yaml", "yaml")).toEqual({ from: "yaml", to: "json", result: { ok: true, output: '{\n  "a": 1\n}' } });
  });
});
