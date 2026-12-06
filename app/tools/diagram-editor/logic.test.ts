import { describe, expect, it } from "vitest";
import { parseDiagram, renderDiagramSvg, sampleDiagrams } from "./logic";

describe("diagram-editor logic", () => {
  it("parses and renders flowcharts, sequence diagrams, and SQL DDL ER diagrams into valid SVG", () => {
    const flow = parseDiagram(sampleDiagrams.flowchart);
    expect(flow.kind).toBe("flowchart");
    if (flow.kind === "flowchart") {
      expect(flow.nodes.length).toBeGreaterThanOrEqual(5);
      expect(flow.edges.length).toBeGreaterThanOrEqual(5);
    }
    expect(renderDiagramSvg(flow)).toContain("<svg");

    const seq = parseDiagram(sampleDiagrams.sequence);
    expect(seq.kind).toBe("sequence");
    if (seq.kind === "sequence") {
      expect(seq.actors).toEqual(["Usuario", "Navegador", "Worker"]);
      expect(seq.steps).toHaveLength(4);
    }
    expect(renderDiagramSvg(seq)).toContain("<svg");

    const er = parseDiagram(sampleDiagrams.er);
    expect(er.kind).toBe("er");
    if (er.kind === "er") {
      expect(er.tables.map((t) => t.name)).toEqual(["clientes", "facturas", "detalle_factura"]);
      expect(er.relations).toHaveLength(2);
    }
    const erSvg = renderDiagramSvg(er);
    expect(erSvg).toContain("clientes");
    expect(erSvg).toContain("PK");
    expect(erSvg).toContain("FK");
  });
});
