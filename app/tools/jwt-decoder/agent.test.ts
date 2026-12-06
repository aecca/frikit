import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [decode] = agentTools("es");
const signal = new AbortController().signal;
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

describe("agentTools", () => {
  it("offers one read-only tool with a schema", () => {
    expect(agentTools("es").map((tool) => tool.name)).toEqual(["decode_jwt"]);
    expect(decode.readOnly).toBe(true);
    expect(decode.input).toMatchObject({ type: "object", required: ["token"] });
  });

  it("decodes a token and its times", () => {
    const token = `${encode({ alg: "HS256" })}.${encode({ sub: "7", iat: 1_700_000_000, exp: 1_700_003_600 })}.sig`;
    expect(decode.run({ token: `Bearer ${token}` }, signal)).toEqual({
      header: { alg: "HS256" },
      payload: { sub: "7", iat: 1_700_000_000, exp: 1_700_003_600 },
      signed: true,
      expired: true,
      not_yet_valid: null,
      expires_at: "2023-11-14T23:13:20.000Z",
      issued_at: "2023-11-14T22:13:20.000Z",
      not_before: null,
    });
  });

  it("explains bad input", () => {
    expect(decode.run({}, signal)).toEqual({ error: "Pass the token in token, as a string." });
    expect(decode.run({ token: "abc" }, signal)).toMatchObject({ error: expect.stringContaining("three parts") });
    expect(decode.run({ token: "a.b.c.d.e" }, signal)).toMatchObject({ error: expect.stringContaining("encrypted") });
    expect(decode.run({ token: `${encode({})}.${encode([1])}.x` }, signal)).toEqual({
      error: "The payload isn't a JSON object.",
    });
  });
});
