import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [encode, decode] = agentTools("es");
const signal = new AbortController().signal;

describe("agentTools", () => {
  it("offers read-only tools with schemas", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["encode_base64", "decode_base64"]);
    for (const tool of agentTools("es")) {
      expect(tool.readOnly).toBe(true);
      expect(tool.input).toMatchObject({ type: "object", required: [expect.any(String)] });
    }
  });

  it("encodes text", () => {
    expect(encode.run({ text: "¿qué?" }, signal)).toEqual({ base64: "wr9xdcOpPw==" });
    expect(encode.run({ text: "¿qué?", url_safe: true }, signal)).toEqual({ base64: "wr9xdcOpPw" });
  });

  it("decodes text and describes files", () => {
    expect(decode.run({ base64: "wr9xdcOpPw" }, signal)).toEqual({ text: "¿qué?", type: "text/plain", bytes: 7 });
    expect(decode.run({ base64: "data:image/png;base64,iVBORw0KGgo=" }, signal)).toEqual({
      text: null,
      type: "image/png",
      extension: "png",
      bytes: 8,
    });
  });

  it("explains bad input", () => {
    expect(encode.run({}, signal)).toEqual({ error: "Pass the text to encode in text, as a string." });
    expect(decode.run({ base64: 3 }, signal)).toEqual({ error: "Pass the Base64 in base64, as a string." });
    expect(decode.run({ base64: "aGk%" }, signal)).toMatchObject({ error: expect.stringContaining('"%" at position 4') });
    expect(decode.run({ base64: "aGVsb" }, signal)).toMatchObject({ error: expect.stringContaining("missing or extra") });
  });
});
