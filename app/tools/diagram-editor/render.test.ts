import { describe, expect, it } from "vitest";
import { draw, markdownOf, standaloneSvg } from "./render";
import { longest } from "./source";

async function drawing(text: string) {
  const outcome = await draw(text);
  if (!("drawing" in outcome)) throw new Error(`no drawing: ${JSON.stringify(outcome.problem)}`);
  return outcome.drawing;
}

async function problem(text: string) {
  const outcome = await draw(text);
  if (!("problem" in outcome)) throw new Error("it drew");
  return outcome.problem;
}

describe("drawing", () => {
  it("loads each kind of diagram the first time it shows up", async () => {
    const flow = await drawing("flowchart LR\n  A[Pedido] --> B[Envío]");
    expect(flow).toMatchObject({ type: "flowchart", source: { from: "mermaid", offset: 0 } });
    expect(flow.svg.startsWith("<svg")).toBe(true);
    expect(flow.width).toBeGreaterThan(0);
    expect(await drawing('pie title Ventas\n  "Tienda" : 60\n  "Web" : 40')).toMatchObject({ type: "pie" });
    expect(await drawing("sequenceDiagram\n  Cliente->>Tienda: Pedido")).toMatchObject({ type: "sequence" });
  });

  it("draws the first mermaid block of a Markdown text", async () => {
    const result = await drawing("# Notas\n\n```mermaid\nflowchart LR\n  A --> B\n```\n");
    expect(result).toMatchObject({ type: "flowchart", source: { from: "markdown", offset: 3 } });
  });

  it("turns SQL into an entity-relationship diagram", async () => {
    const result = await drawing("CREATE TABLE clientes (id int PRIMARY KEY);\nCREATE TABLE pedidos (id int PRIMARY KEY, cliente_id int REFERENCES clientes(id));");
    expect(result).toMatchObject({ type: "er", source: { from: "sql", tables: 2, relations: 1 } });
  });
});

describe("problems", () => {
  it("points at the line and column of the text as written", async () => {
    expect(await problem("flowchart LR\n  A --> B\n  B -> C")).toMatchObject({ kind: "syntax", line: 3, column: 5, snippet: "  B -> C\n----^" });
    expect(await problem("---\ntitle: Hola\n---\n%% nota\nflowchart LR\n  A --> B\n  B -> C")).toMatchObject({ kind: "syntax", line: 7 });
    expect(await problem("Texto\n\n```mermaid\nflowchart LR\n  A --> B\n  B -> C\n```")).toMatchObject({ kind: "syntax", line: 6, column: 5 });
  });

  it("keeps the parser's hint without repeating the line", async () => {
    const found = await problem("flowchart LR\n  A --> B\n  B -> C");
    expect(found).toMatchObject({ detail: "Expecting 'SEMI', 'NEWLINE', 'EOF', got 'MINUS'" });
  });

  it("tells unknown diagrams and oversized ones apart", async () => {
    expect(await problem("hola mundo")).toEqual({ kind: "unknown" });
    expect(await problem(`flowchart LR\n${"  A --> B\n".repeat(Math.ceil(longest / 10))}`)).toEqual({ kind: "size" });
  });
});

describe("files", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" class="pele" viewBox="0 0 120 40" width="120" height="40" style="--_bg:var(--pele-bg,#fff)"><g/></svg>';

  it("writes the colors and the background into the SVG so it looks the same anywhere", () => {
    const file = standaloneSvg(svg, { "--pele-bg": "#18181b", "--pele-fg": "#e4e4e7" }, "#18181b");
    expect(file).toContain('style="--pele-bg:#18181b;--pele-fg:#e4e4e7;--_bg:var(--pele-bg,#fff)"');
    expect(file).toContain('<rect x="0" y="0" width="120" height="40" fill="#18181b"/><g/>');
  });

  it("can leave the background out and change the pixel size", () => {
    const file = standaloneSvg(svg, {}, null, { width: 480, height: 160 });
    expect(file).toContain('width="480" height="160"');
    expect(file).not.toContain("<rect");
  });

  it("wraps the code for Markdown", () => {
    expect(markdownOf("flowchart LR\n  A --> B\n")).toBe("```mermaid\nflowchart LR\n  A --> B\n```\n");
    expect(markdownOf("flowchart LR\n  A[```] --> B")).toBe("```mermaid\nflowchart LR\n  A[```] --> B\n```\n");
    expect(markdownOf("flowchart LR\n  A --> B\n  ```")).toBe("~~~mermaid\nflowchart LR\n  A --> B\n  ```\n~~~\n");
  });
});
