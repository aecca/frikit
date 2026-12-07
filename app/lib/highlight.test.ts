import { describe, expect, it } from "vitest";
import { splitTokensByLine, tokenizeCode } from "./highlight";

describe("syntax highlighter", () => {
  it("tokenizes JSON keys, strings, numbers, and booleans without dropping characters", () => {
    const src = '{\n  "name": "frikit",\n  "count": 96,\n  "offline": true\n}';
    const tokens = tokenizeCode(src, "json");
    expect(tokens.map((t) => t.value).join("")).toBe(src);
    expect(tokens).toContainEqual({ kind: "key", value: '"name"' });
    expect(tokens).toContainEqual({ kind: "string", value: '"frikit"' });
    expect(tokens).toContainEqual({ kind: "number", value: "96" });
    expect(tokens).toContainEqual({ kind: "boolean", value: "true" });
  });

  it("tokenizes SQL keywords, strings, comments, and numbers", () => {
    const src = "-- ventas\nSELECT id, 'PE' FROM orders WHERE total > 100;";
    const tokens = tokenizeCode(src, "sql");
    expect(tokens.map((t) => t.value).join("")).toBe(src);
    expect(tokens).toContainEqual({ kind: "comment", value: "-- ventas" });
    expect(tokens).toContainEqual({ kind: "keyword", value: "SELECT" });
    expect(tokens).toContainEqual({ kind: "string", value: "'PE'" });
    expect(tokens).toContainEqual({ kind: "number", value: "100" });
  });

  it("tokenizes YAML, TOML, and HTML and splits lines accurately", () => {
    const yaml = "app: frikit\nport: 8080\nenabled: true";
    expect(tokenizeCode(yaml, "yaml").map((t) => t.value).join("")).toBe(yaml);
    expect(splitTokensByLine(tokenizeCode(yaml, "yaml"))).toHaveLength(3);

    const toml = '[server]\nport = 3000\nname = "frikit"';
    const tomlTokens = tokenizeCode(toml, "toml");
    expect(tomlTokens.map((t) => t.value).join("")).toBe(toml);
    expect(tomlTokens).toContainEqual({ kind: "keyword", value: "[server]" });

    const html = '<meta property="og:title" content="frikit" />';
    const htmlTokens = tokenizeCode(html, "html");
    expect(htmlTokens.map((t) => t.value).join("")).toBe(html);
    expect(htmlTokens).toContainEqual({ kind: "tag", value: "<meta" });
    expect(htmlTokens).toContainEqual({ kind: "string", value: '"og:title"' });
  });

  it("colors Mermaid keywords only at the start of a line, plus arrows, labels and comments", () => {
    const src = 'flowchart LR\n  %% pedidos\n  A[Pedido] -->|Sí| B{"¿Pagado?"}\n  B -.-> end\nend\nCLIENTE ||--o{ PEDIDO : hace';
    const tokens = tokenizeCode(src, "mermaid");
    expect(tokens.map((t) => t.value).join("")).toBe(src);
    expect(tokens).toContainEqual({ kind: "keyword", value: "flowchart" });
    expect(tokens).toContainEqual({ kind: "comment", value: "%% pedidos" });
    expect(tokens).toContainEqual({ kind: "punct", value: "-->" });
    expect(tokens).toContainEqual({ kind: "punct", value: "-.->" });
    expect(tokens).toContainEqual({ kind: "punct", value: "||--o{" });
    expect(tokens).toContainEqual({ kind: "string", value: '"¿Pagado?"' });
    const ends = tokens.filter((t) => t.value.trim() === "end");
    expect(ends.map((t) => t.kind)).toEqual(["plain", "keyword"]);
  });
});
