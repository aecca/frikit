import { createElement, StrictMode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Block, ListItem, Paragraph, WordDocument } from "./model";
import { WordPreview } from "./preview";

function item(text: string, list: ListItem): Paragraph {
  return { kind: "paragraph", runs: [{ text }], list };
}

function document(pages: Block[][]): WordDocument {
  return {
    title: "",
    font: "Arial",
    size: 11,
    margins: { top: 72, right: 72, bottom: 72, left: 72, header: 36, footer: 36 },
    pages: pages.map((blocks) => ({ width: 612, height: 792, blocks })),
    header: [],
    footer: [],
  };
}

function markers(doc: WordDocument) {
  const html = renderToStaticMarkup(createElement(StrictMode, null, createElement(WordPreview, { doc, source: () => undefined, label: (page: number) => `Página ${page}` })));
  return [...html.matchAll(/<span class="inline-block"[^>]*>([^<]+)<\/span>/g)].map((match) => match[1]);
}

describe("WordPreview", () => {
  it("numbers lists across pages, tables and interruptions the way Word does", () => {
    const steps: ListItem = { id: 1, level: 0, format: "decimal", start: 1, suffix: ".", marker: "" };
    const later: ListItem = { id: 2, level: 0, format: "decimal", start: 4, suffix: ".", marker: "" };
    const dots: ListItem = { id: 3, level: 1, format: "bullet", start: 1, suffix: ".", marker: "" };
    const doc = document([
      [item("Primero", steps), item("Segundo", steps), item("Detalle", dots)],
      [
        item("Tercero", steps),
        { kind: "table", columns: [200], rows: [{ cells: [{ span: 1, blocks: [item("Cuarto", later)] }] }] },
        item("Quinto", later),
      ],
    ]);
    expect(markers(doc)).toEqual(["1.", "2.", "◦", "3.", "4.", "5."]);
    expect(markers(doc)).toEqual(markers(doc));
  });
});
