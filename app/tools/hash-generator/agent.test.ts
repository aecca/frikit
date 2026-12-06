import { describe, expect, it } from "vitest";
import en from "~/i18n/en";
import es from "~/i18n/es";
import { agentTools } from "./agent";

const [hashTextTool] = agentTools("es", es);

function run(input: Record<string, unknown>) {
  return hashTextTool.run(input, new AbortController().signal);
}

describe("hash_text", () => {
  it("is one read-only tool with a schema", () => {
    expect(agentTools("es", es).map((tool) => tool.name)).toEqual(["hash_text"]);
    expect(hashTextTool.readOnly).toBe(true);
    expect(hashTextTool.input).toMatchObject({ type: "object", required: ["text"] });
  });

  it("returns the four digests of a text", async () => {
    expect(await run({ text: "abc" })).toEqual({
      md5: "900150983cd24fb0d6963f7d28e17f72",
      sha1: "a9993e364706816aba3e25717850c26c9cd0d89d",
      sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      sha512:
        "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
    });
  });

  it("returns only the algorithms asked for", async () => {
    expect(await run({ text: "abc", algorithms: ["md5"] })).toEqual({ md5: "900150983cd24fb0d6963f7d28e17f72" });
  });

  it("compares with an expected hash in the page's language", async () => {
    expect(await run({ text: "abc", algorithms: ["md5"], expected: "BA7816BF8F01CFEA414140DE5DAE2223B00361A396177A9CB410FF61F20015AD" })).toEqual({
      md5: "900150983cd24fb0d6963f7d28e17f72",
      sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      comparison: { algorithm: "sha256", matches: true, message: "Coincide con el SHA-256." },
    });
    const [english] = agentTools("en", en);
    expect(await english.run({ text: "abd", expected: "900150983cd24fb0d6963f7d28e17f72" }, new AbortController().signal)).toMatchObject({
      comparison: { algorithm: "md5", matches: false, message: "It doesn't match the MD5." },
    });
  });

  it("explains bad input instead of failing", async () => {
    expect(await run({})).toEqual({ error: expect.stringContaining("text") });
    expect(await run({ text: 42 })).toEqual({ error: expect.stringContaining("text") });
    expect(await run({ text: "abc", algorithms: ["sha384"] })).toEqual({ error: expect.stringContaining("md5") });
    expect(await run({ text: "abc", algorithms: [] })).toEqual({ error: expect.stringContaining("md5") });
    expect(await run({ text: "abc", algorithms: "md5" })).toEqual({ error: expect.stringContaining("md5") });
    expect(await run({ text: "abc", expected: "123" })).toEqual({ error: expect.stringContaining("SHA-256") });
    expect(await run({ text: "abc", expected: 123 })).toEqual({ error: expect.stringContaining("expected") });
  });
});
