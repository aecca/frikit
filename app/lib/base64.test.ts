import { describe, expect, it } from "vitest";
import { decodeBase64, encodeBytes, encodeText } from "./base64";
import { readText } from "./text";

const bytesOf = (...values: number[]) => new Uint8Array(values);

function decoded(input: string) {
  const result = decodeBase64(input);
  if (!result.ok) throw new Error(result.problem);
  return result;
}

describe("encodeText", () => {
  it("encodes UTF-8 text", () => {
    expect(encodeText("hola", "standard")).toBe("aG9sYQ==");
    expect(encodeText("año ñandú €", "standard")).toBe("YcOxbyDDsWFuZMO6IOKCrA==");
    expect(encodeText("", "standard")).toBe("");
  });

  it("writes the URL-safe variant without padding", () => {
    expect(encodeText("¿?>", "standard")).toBe("wr8/Pg==");
    expect(encodeText("¿?>", "url")).toBe("wr8_Pg");
  });

  it("writes a data URL", () => {
    expect(encodeText("hi", "dataUrl")).toBe("data:text/plain;charset=utf-8;base64,aGk=");
  });
});

describe("encodeBytes", () => {
  it("matches Node for large inputs across chunks", () => {
    const bytes = new Uint8Array(100_003).map((_, index) => (index * 7919) % 256);
    expect(encodeBytes(bytes, "standard")).toBe(Buffer.from(bytes).toString("base64"));
    expect(encodeBytes(bytes, "url")).toBe(Buffer.from(bytes).toString("base64url"));
  });

  it("uses the given type in data URLs", () => {
    expect(encodeBytes(bytesOf(0x89, 0x50), "dataUrl", "image/png")).toBe("data:image/png;base64,iVA=");
    expect(encodeBytes(bytesOf(1), "dataUrl")).toBe("data:application/octet-stream;base64,AQ==");
  });
});

describe("decodeBase64", () => {
  it("decodes standard, URL-safe and unpadded text", () => {
    expect(readText(decoded("aG9sYQ==").bytes)).toBe("hola");
    expect([...decoded("wr8_Pg").bytes]).toEqual([...decoded("wr8/Pg==").bytes]);
    expect(readText(decoded("aG9sYQ").bytes)).toBe("hola");
  });

  it("ignores spaces and line breaks", () => {
    expect(readText(decoded(" aG9s\r\n YQ==\n").bytes)).toBe("hola");
  });

  it("reads data URLs and their type", () => {
    expect(decoded("data:image/png;base64,iVBORw==")).toMatchObject({ declared: "image/png" });
    expect(decoded("  DATA:Text/Plain;charset=utf-8;base64,aGk=")).toMatchObject({ declared: "text/plain" });
    expect(decoded("data:;base64,aGk=").declared).toBeUndefined();
  });

  it("decodes nothing to nothing", () => {
    expect(decoded("").bytes.length).toBe(0);
  });

  it("points at characters that do not belong", () => {
    expect(decodeBase64("aGk%3D")).toEqual({ ok: false, problem: "character", found: "%", position: 4 });
    expect(decodeBase64("aG😀k")).toEqual({ ok: false, problem: "character", found: "😀", position: 3 });
    expect(decodeBase64("aG=k")).toEqual({ ok: false, problem: "character", found: "=", position: 3 });
    expect(decodeBase64("aGk====")).toEqual({ ok: false, problem: "character", found: "=", position: 4 });
    expect(decodeBase64("data:text/plain,hola")).toMatchObject({ problem: "character", found: ":" });
  });

  it("notices a missing or extra character", () => {
    expect(decodeBase64("aG9sY")).toEqual({ ok: false, problem: "length" });
    expect(decodeBase64("aG9sYQ=")).toEqual({ ok: false, problem: "length" });
  });
});
