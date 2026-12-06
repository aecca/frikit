import { describe, expect, it } from "vitest";
import { preview, readText, utf8Length } from "./text";

describe("utf8Length", () => {
  it("counts bytes", () => {
    expect(utf8Length("a")).toBe(1);
    expect(utf8Length("á")).toBe(2);
    expect(utf8Length("€")).toBe(3);
    expect(utf8Length("😀")).toBe(4);
  });
});

describe("preview", () => {
  it("keeps short text whole", () => {
    expect(preview("abc", 10)).toEqual({ text: "abc", cut: false });
  });

  it("cuts long text at the end of a line", () => {
    expect(preview("1234\n6789\nabcd", 12)).toEqual({ text: "1234\n6789", cut: true });
  });

  it("cuts a single long line at the limit", () => {
    expect(preview("x".repeat(30), 12)).toEqual({ text: "x".repeat(12), cut: true });
  });
});

describe("readText", () => {
  it("accepts UTF-8 text with line breaks and tabs", () => {
    expect(readText(new TextEncoder().encode("a\tb\r\nñ"))).toBe("a\tb\r\nñ");
  });

  it("rejects invalid UTF-8 and control characters", () => {
    expect(readText(new Uint8Array([0xc3, 0x28]))).toBeNull();
    expect(readText(new Uint8Array([0x61, 0x00, 0x62]))).toBeNull();
  });
});
