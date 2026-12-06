import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [convertCase] = agentTools("es");
const signal = new AbortController().signal;

describe("convert_case", () => {
  it("is a read-only tool that asks for the text and the case", () => {
    expect(convertCase.name).toBe("convert_case");
    expect(convertCase.readOnly).toBe(true);
    expect(convertCase.input).toMatchObject({ required: ["text", "case"] });
  });

  it("converts to each case like the page", () => {
    const text = "¿qué TAL? muy bien.\nél llegó";
    expect(convertCase.run({ text, case: "upper" }, signal)).toEqual({ text: "¿QUÉ TAL? MUY BIEN.\nÉL LLEGÓ" });
    expect(convertCase.run({ text, case: "lower" }, signal)).toEqual({ text: "¿qué tal? muy bien.\nél llegó" });
    expect(convertCase.run({ text, case: "sentence" }, signal)).toEqual({ text: "¿Qué tal? Muy bien.\nÉl llegó" });
    expect(convertCase.run({ text, case: "words" }, signal)).toEqual({ text: "¿Qué Tal? Muy Bien.\nÉl Llegó" });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(convertCase.run({ case: "upper" }, signal)).toEqual({ error: expect.stringContaining("text") });
    expect(convertCase.run({ text: "hola", case: "title" }, signal)).toEqual({
      error: "Set case to upper, lower, sentence or words.",
    });
    expect(convertCase.run({ text: "hola" }, signal)).toHaveProperty("error");
  });
});
