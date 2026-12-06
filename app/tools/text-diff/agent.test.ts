import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [compareTexts] = agentTools("es");
const signal = new AbortController().signal;

describe("compare_texts", () => {
  it("is a read-only tool that asks for both versions", () => {
    expect(compareTexts.name).toBe("compare_texts");
    expect(compareTexts.readOnly).toBe(true);
    expect(compareTexts.input).toMatchObject({
      required: ["before", "after"],
      properties: { by: { enum: ["words", "lines"], default: "words" } },
    });
  });

  it("finds the changed words like the page", () => {
    const before = "El plazo es de treinta días calendario para pagar.";
    const after = "El plazo es de sesenta días calendario para pagar y firmar.";
    expect(compareTexts.run({ before, after }, signal)).toEqual({
      same: false,
      comparedBy: "words",
      changes: 2,
      added: 3,
      removed: 1,
      parts: [
        { type: "equal", text: "El plazo es de " },
        { type: "removed", text: "treinta" },
        { type: "added", text: "sesenta" },
        { type: "equal", text: " días calendario para pagar" },
        { type: "added", text: " y firmar" },
        { type: "equal", text: "." },
      ],
    });
  });

  it("compares by lines and says when the texts are the same", () => {
    expect(compareTexts.run({ before: "uno\ndos\ntres", after: "uno\nDOS\ntres", by: "lines" }, signal)).toMatchObject({
      comparedBy: "lines",
      changes: 1,
      added: 1,
      removed: 1,
      parts: [
        { type: "equal", text: "uno\n" },
        { type: "removed", text: "dos\n" },
        { type: "added", text: "DOS\n" },
        { type: "equal", text: "tres\n" },
      ],
    });
    expect(compareTexts.run({ before: "Hola", after: "Hola" }, signal)).toMatchObject({ same: true, changes: 0 });
  });

  it("shortens long unchanged stretches and says how much was left out", () => {
    const long = "palabra ".repeat(100);
    const result = compareTexts.run({ before: `${long}fin`, after: `${long}final` }, signal) as {
      parts: { type: string; text: string; omitted?: number }[];
    };
    expect(result.parts[0]).toEqual({
      type: "equal",
      text: `${long.slice(0, 80)}…${long.slice(-80)}`,
      omitted: 640,
    });
    expect(result.parts.slice(1)).toEqual([
      { type: "removed", text: "fin" },
      { type: "added", text: "final" },
    ]);
  });

  it("explains what to fix when the input is wrong", () => {
    expect(compareTexts.run({ before: "a" }, signal)).toEqual({ error: expect.stringContaining("after") });
    expect(compareTexts.run({ before: "a", after: "b", by: "chars" }, signal)).toEqual({ error: "Set by to words or lines." });
  });
});
