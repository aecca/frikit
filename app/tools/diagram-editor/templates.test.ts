import { type DiagramType, render } from "pele";
import { describe, expect, it } from "vitest";
import { langs } from "~/lib/paths";
import { isSql, sqlToMermaid } from "./source";
import { type TemplateId, templateIds, templates } from "./templates";

const kinds: Record<TemplateId, DiagramType> = {
  flowchart: "flowchart",
  org: "flowchart",
  sequence: "sequence",
  class: "class",
  usecase: "usecase",
  er: "er",
  sql: "er",
  state: "state",
  gantt: "gantt",
  mindmap: "mindmap",
  timeline: "timeline",
  ishikawa: "ishikawa",
  venn: "venn",
  pie: "pie",
  xychart: "xychart",
  quadrant: "quadrantChart",
  journey: "journey",
  git: "gitGraph",
  kanban: "kanban",
  architecture: "architecture",
  sankey: "sankey",
};

describe("templates", () => {
  it.each(templateIds.flatMap((id) => langs.map((lang) => [id, lang] as const)))("%s in %s draws the diagram it says", (id, lang) => {
    const text = templates[id][lang];
    expect(isSql(text)).toBe(id === "sql");
    const code = isSql(text) ? (sqlToMermaid(text)?.code ?? "") : text;
    const drawn = render(code, { responsive: false });
    expect(drawn.type).toBe(kinds[id]);
    expect(drawn.width).toBeGreaterThan(100);
    expect(drawn.height).toBeGreaterThan(50);
  });
});
