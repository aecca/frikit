import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [encode, decode, parse] = agentTools("es");
const signal = new AbortController().signal;

describe("agentTools", () => {
  it("offers read-only tools with schemas", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["encode_url", "decode_url", "parse_url"]);
    for (const tool of agentTools("es")) {
      expect(tool.readOnly).toBe(true);
      expect(tool.input).toMatchObject({ type: "object", required: [expect.any(String)] });
    }
  });

  it("encodes and decodes", () => {
    expect(encode.run({ text: "a b/ñ" }, signal)).toEqual({ encoded: "a%20b%2F%C3%B1" });
    expect(encode.run({ text: "https://x.com/a b", full_url: true }, signal)).toEqual({ encoded: "https://x.com/a%20b" });
    expect(decode.run({ text: "a+b%2Fc" }, signal)).toEqual({ decoded: "a b/c" });
    expect(decode.run({ text: "a+b", plus_as_space: false }, signal)).toEqual({ decoded: "a+b" });
  });

  it("parses a URL", () => {
    expect(parse.run({ url: "https://ejemplo.com:8080/b%C3%BAsqueda?q=hola+mundo&page=2#arriba" }, signal)).toEqual({
      scheme: "https",
      user: null,
      host: "ejemplo.com",
      port: 8080,
      path: "/búsqueda",
      query: "q=hola+mundo&page=2",
      fragment: "arriba",
      params: [
        { name: "q", value: "hola mundo" },
        { name: "page", value: "2" },
      ],
    });
  });

  it("explains bad input", () => {
    expect(encode.run({}, signal)).toEqual({ error: "Pass the text to encode in text, as a string." });
    expect(decode.run({ text: 1 }, signal)).toEqual({ error: "Pass the text to decode in text, as a string." });
    expect(parse.run({ url: " " }, signal)).toEqual({ error: "Pass the URL in url, as a string." });
  });
});
