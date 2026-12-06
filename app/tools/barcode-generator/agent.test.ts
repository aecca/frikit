import { describe, expect, it, vi } from "vitest";
import { agentTools } from "./agent";

vi.mock("./writer", async () => {
  const { readFileSync } = await import("node:fs");
  const { createRequire } = await import("node:module");
  const { prepareZXingModule, writeBarcode } = await import("zxing-wasm/writer");
  const bytes = readFileSync(createRequire(import.meta.url).resolve("zxing-wasm/writer/zxing_writer.wasm"));
  prepareZXingModule({
    overrides: { wasmBinary: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) },
  });
  return { write: writeBarcode };
});

const [createBarcode] = agentTools("es");
const signal = new AbortController().signal;

function run(input: Record<string, unknown>) {
  return createBarcode.run(input, signal) as Promise<Record<string, unknown>>;
}

describe("create_barcode", () => {
  it("is a read-only tool with a schema", () => {
    expect(createBarcode.name).toBe("create_barcode");
    expect(createBarcode.readOnly).toBe(true);
    expect(createBarcode.input).toMatchObject({ required: ["format", "value"] });
  });

  it("returns the SVG and the full value", async () => {
    const result = await run({ format: "ean13", value: "775018200012" });
    expect(result.value).toBe("7750182000123");
    expect(result.format).toBe("ean13");
    expect(result.svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="565" height="295" viewBox="0 0 113 59">/);
    expect(result.svg).toContain(">000123</text>");
  });

  it("makes every format", async () => {
    for (const [format, value] of [
      ["code128", "PED-0042"],
      ["ean8", "9638507"],
      ["upca", "03600029145"],
      ["code39", "PED-0042"],
      ["itf14", "1540014128876"],
      ["datamatrix", "https://ejemplo.pe"],
      ["pdf417", "Envío 42"],
    ]) {
      expect((await run({ format, value })).svg).toMatch(/^<svg /);
    }
  });

  it("explains how to fix a bad value", async () => {
    expect(await run({ format: "ean13", value: "7750182000124" })).toEqual({
      error: "The check digit does not match: it should be 3. Send the number without it to have it added.",
    });
    expect(await run({ format: "ean8", value: "12" })).toEqual({ error: "EAN-8 takes 7 digits, or 8 with the check digit." });
    expect(await run({ format: "upca", value: "12A" })).toEqual({
      error: "UPC-A takes digits only. Remove letters and other symbols.",
    });
    expect(await run({ format: "code39", value: "año" })).toEqual({
      error: "Code 39 takes only A–Z, 0–9, space and - . $ / + %. Use code128 for other text.",
    });
    expect(await run({ format: "code128", value: "10 €" })).toEqual({
      error: "Code 128 cannot hold €. Use datamatrix for any text.",
    });
    expect(await run({ format: "pdf417", value: "x".repeat(2000) })).toEqual({
      error: "That is too much content for PDF417. Shorten it.",
    });
    expect(await run({ format: "code39", value: "A".repeat(90) })).toEqual({
      error: "That is too much content for Code 39. Shorten it, or use datamatrix.",
    });
    expect(await run({ format: "itf14", value: " " })).toEqual({
      error: "The value is empty. Send the text or number to encode.",
    });
  });

  it("refuses unknown formats and values that are not text", async () => {
    expect(await run({ format: "qr", value: "x" })).toEqual({
      error: "Use one of these formats: code128, ean13, ean8, upca, code39, itf14, datamatrix, pdf417.",
    });
    expect(await run({ format: "ean13", value: 775018200012 })).toEqual({ error: "Send the value as text." });
  });
});
