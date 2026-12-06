import { describe, expect, it } from "vitest";
import { claimTime, cleanToken, decodeJwt, relative, validity } from "./logic";

const encode = (value: unknown) => Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");

function token(payload: unknown, header: unknown = { alg: "HS256", typ: "JWT" }, signature = "c2lnbmF0dXJl") {
  return `${encode(header)}.${encode(payload)}.${signature}`;
}

describe("decodeJwt", () => {
  it("decodes the header and payload", () => {
    const result = decodeJwt(token({ sub: "123", name: "Añá", admin: true, iat: 1764950000 }));
    expect(result).toEqual({
      ok: true,
      header: { data: { alg: "HS256", typ: "JWT" }, text: '{\n  "alg": "HS256",\n  "typ": "JWT"\n}' },
      payload: {
        data: { sub: "123", name: "Añá", admin: true, iat: 1764950000 },
        text: '{\n  "sub": "123",\n  "name": "Añá",\n  "admin": true,\n  "iat": 1764950000\n}',
      },
      signed: true,
    });
  });

  it("keeps big numbers as written in the text", () => {
    const result = decodeJwt(token('{"id":12345678901234567890}'));
    expect(result.ok && result.payload.text).toBe('{\n  "id": 12345678901234567890\n}');
  });

  it("accepts a Bearer prefix, quotes, spaces and line breaks", () => {
    const plain = token({ sub: "1" });
    for (const input of [`Bearer ${plain}`, `Authorization: Bearer ${plain}`, `"${plain}"`, ` ${plain.slice(0, 10)}\n${plain.slice(10)} `]) {
      expect(decodeJwt(input).ok).toBe(true);
    }
    expect(cleanToken(`bearer  ${plain}`)).toBe(plain);
  });

  it("notices unsigned tokens", () => {
    expect(decodeJwt(token({ sub: "1" }, { alg: "none" }, ""))).toMatchObject({ ok: true, signed: false });
    expect(decodeJwt(token({ sub: "1" }, { alg: "none" }))).toMatchObject({ ok: true, signed: false });
  });

  it("explains what is wrong", () => {
    expect(decodeJwt("hola")).toEqual({ ok: false, problem: "parts" });
    expect(decodeJwt("a.b")).toEqual({ ok: false, problem: "parts" });
    expect(decodeJwt(".e30.x")).toEqual({ ok: false, problem: "parts" });
    expect(decodeJwt("a.b.c.d.e")).toEqual({ ok: false, problem: "encrypted" });
    expect(decodeJwt(`e30%.${encode({})}.x`)).toEqual({ ok: false, problem: "base64", section: "header" });
    expect(decodeJwt(`${encode({ alg: "HS256" })}.${encode("no es json")}.x`)).toEqual({
      ok: false,
      problem: "json",
      section: "payload",
    });
    expect(decodeJwt(`${encode([1])}.${encode({})}.x`)).toEqual({ ok: false, problem: "json", section: "header" });
    expect(decodeJwt(`${encode({})}.${Buffer.from([0xff, 0xfe]).toString("base64url")}.x`)).toEqual({
      ok: false,
      problem: "base64",
      section: "payload",
    });
  });
});

describe("claimTime", () => {
  it("reads NumericDate claims in seconds", () => {
    expect(claimTime({ exp: 1764950000 }, "exp")).toBe(1764950000000);
    expect(claimTime({ exp: "1764950000" }, "exp")).toBeNull();
    expect(claimTime({ exp: 1e20 }, "exp")).toBeNull();
    expect(claimTime({}, "nbf")).toBeNull();
  });
});

describe("validity", () => {
  const now = 1_764_950_000_000;

  it("tells valid, expired, early and open tokens apart", () => {
    expect(validity({ exp: now / 1000 + 60 }, now)).toBe("valid");
    expect(validity({ exp: now / 1000 }, now)).toBe("expired");
    expect(validity({ exp: now / 1000 + 600, nbf: now / 1000 + 60 }, now)).toBe("early");
    expect(validity({ nbf: now / 1000 - 60 }, now)).toBe("open");
    expect(validity({ exp: now / 1000 - 1, nbf: now / 1000 + 60 }, now)).toBe("expired");
  });
});

describe("relative", () => {
  it("picks the largest whole unit", () => {
    expect(relative(0, 30_000)).toEqual({ value: 30, unit: "second" });
    expect(relative(0, -150_000)).toEqual({ value: -3, unit: "minute" });
    expect(relative(0, 2 * 3600_000)).toEqual({ value: 2, unit: "hour" });
    expect(relative(0, -3 * 86400_000)).toEqual({ value: -3, unit: "day" });
    expect(relative(0, 400 * 86400_000)).toEqual({ value: 1, unit: "year" });
    expect(relative(5, 5)).toEqual({ value: 0, unit: "second" });
  });
});
