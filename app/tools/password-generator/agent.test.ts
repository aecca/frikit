import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [generate] = agentTools("es");
const signal = new AbortController().signal;

describe("generate_password", () => {
  it("is a read-only tool with the page's options", () => {
    expect(generate.name).toBe("generate_password");
    expect(generate.readOnly).toBe(true);
    expect(generate.input).toMatchObject({
      properties: {
        length: { type: "integer", minimum: 8, maximum: 64, default: 16 },
        characters: { items: { enum: ["upper", "lower", "digits", "symbols"] } },
        avoidLookAlikes: { type: "boolean", default: true },
      },
    });
  });

  it("makes a strong password like the page does by default", () => {
    const result = generate.run({}, signal);
    expect(result).toEqual({ password: expect.any(String), strength: "veryStrong", entropyBits: 97 });
    const { password } = result as { password: string };
    expect(password).toHaveLength(16);
    expect(password).toMatch(/[A-Z]/);
    expect(password).toMatch(/[a-z]/);
    expect(password).toMatch(/\d/);
    expect(password).toMatch(/[!#$%&*+\-=?@_]/);
    expect(password).not.toMatch(/[Il1O0o]/);
    expect(generate.run({}, signal)).not.toEqual(result);
  });

  it("uses every option", () => {
    const result = generate.run({ length: 8, characters: ["digits"], avoidLookAlikes: false }, signal);
    expect(result).toEqual({ password: expect.stringMatching(/^\d{8}$/), strength: "weak", entropyBits: 27 });
    expect(generate.run({ length: 64, characters: ["lower", "upper"] }, signal)).toEqual({
      password: expect.stringMatching(/^[A-Za-z]{64}$/),
      strength: "veryStrong",
      entropyBits: 357,
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(generate.run({ length: 7 }, signal)).toEqual({ error: "Send length as a whole number from 8 to 64, or leave it out for 16." });
    expect(generate.run({ length: 65 }, signal)).toHaveProperty("error");
    expect(generate.run({ length: 12.5 }, signal)).toHaveProperty("error");
    expect(generate.run({ length: "16" }, signal)).toHaveProperty("error");
    expect(generate.run({ characters: [] }, signal)).toEqual({
      error: "List one or more of upper, lower, digits and symbols in characters, or leave it out to use all four.",
    });
    expect(generate.run({ characters: ["emoji"] }, signal)).toHaveProperty("error");
    expect(generate.run({ characters: "digits" }, signal)).toHaveProperty("error");
    expect(generate.run({ avoidLookAlikes: "yes" }, signal)).toEqual({ error: "Set avoidLookAlikes to true or false, or leave it out." });
  });
});
