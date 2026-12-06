import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import * as reader from "zxing-wasm/reader";
import * as writer from "zxing-wasm/writer";
import {
  checkDigit,
  createBarcode,
  type Drawing,
  fileName,
  formats,
  isFormat,
  pngScale,
  pngTargets,
  prepareValue,
  problemOfError,
  readDrawing,
  svgMarkup,
} from "./logic";

const require = createRequire(import.meta.url);

function wasm(path: string) {
  const bytes = readFileSync(require.resolve(path));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

beforeAll(() => {
  writer.prepareZXingModule({ overrides: { wasmBinary: wasm("zxing-wasm/writer/zxing_writer.wasm") } });
  reader.prepareZXingModule({ overrides: { wasmBinary: wasm("zxing-wasm/reader/zxing_reader.wasm") } });
});

function rasterize(drawing: Drawing, scale = 3) {
  const width = drawing.width * scale;
  const height = drawing.height * scale;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [, x, y, w, h] of drawing.content.matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-\d+Z/g)) {
    for (let row = Number(y) * scale; row < (Number(y) + Number(h)) * scale; row += 1) {
      for (let column = Number(x) * scale; column < (Number(x) + Number(w)) * scale; column += 1) {
        const index = (row * width + column) * 4;
        data[index] = data[index + 1] = data[index + 2] = 0;
      }
    }
  }
  return { width, height, data, colorSpace: "srgb" as const };
}

async function scan(drawing: Drawing) {
  const found = await reader.readBarcodes(rasterize(drawing), { tryHarder: true });
  return found.map((result) => ({ format: result.format, text: result.text }));
}

describe("checkDigit", () => {
  it("computes GTIN check digits", () => {
    expect(checkDigit("775018200012")).toBe("3");
    expect(checkDigit("400638133393")).toBe("1");
    expect(checkDigit("9638507")).toBe("4");
    expect(checkDigit("03600029145")).toBe("2");
    expect(checkDigit("1540014128876")).toBe("3");
    expect(checkDigit("000000000000")).toBe("0");
  });
});

describe("prepareValue", () => {
  it("adds the missing check digit", () => {
    expect(prepareValue("ean13", "775018200012")).toEqual({ ok: true, value: "7750182000123", added: true });
    expect(prepareValue("ean8", "9638507")).toEqual({ ok: true, value: "96385074", added: true });
    expect(prepareValue("upca", "03600029145")).toEqual({ ok: true, value: "036000291452", added: true });
    expect(prepareValue("itf14", "1540014128876")).toEqual({ ok: true, value: "15400141288763", added: true });
  });

  it("keeps a full number whose check digit is right", () => {
    expect(prepareValue("ean13", "7750182000123")).toEqual({ ok: true, value: "7750182000123", added: false });
  });

  it("accepts spaces, dots and dashes between the digits", () => {
    expect(prepareValue("ean13", " 775 0182-000.123 ")).toEqual({ ok: true, value: "7750182000123", added: false });
  });

  it("says what is wrong with a number", () => {
    expect(prepareValue("ean13", "7750182000124")).toEqual({ ok: false, problem: { kind: "checkDigit", expected: "3" } });
    expect(prepareValue("ean13", "77501820")).toEqual({ ok: false, problem: { kind: "length", digits: 13 } });
    expect(prepareValue("ean8", "123456789")).toEqual({ ok: false, problem: { kind: "length", digits: 8 } });
    expect(prepareValue("upca", "0360002914A")).toEqual({ ok: false, problem: { kind: "digits" } });
    expect(prepareValue("itf14", "   ")).toEqual({ ok: false, problem: { kind: "empty" } });
  });

  it("writes Code 39 in capitals and refuses what it cannot hold", () => {
    expect(prepareValue("code39", " abc-123 ")).toEqual({ ok: true, value: "ABC-123", added: false });
    expect(prepareValue("code39", "año_1_ñ")).toEqual({ ok: false, problem: { kind: "characters", characters: ["Ñ", "_"] } });
    expect(prepareValue("code39", "A".repeat(87))).toEqual({ ok: false, problem: { kind: "tooLong" } });
  });

  it("lets Code 128 hold Latin text but not other scripts", () => {
    expect(prepareValue("code128", "Niño 2025")).toEqual({ ok: true, value: "Niño 2025", added: false });
    expect(prepareValue("code128", "Precio 10 € ✓ €")).toEqual({
      ok: false,
      problem: { kind: "characters", characters: ["€", "✓"] },
    });
    expect(prepareValue("code128", "a".repeat(257))).toEqual({ ok: false, problem: { kind: "tooLong" } });
  });

  it("lets Data Matrix and PDF417 hold any text", () => {
    expect(prepareValue("datamatrix", "Año 2025 € ✓\nSegunda línea")).toEqual({
      ok: true,
      value: "Año 2025 € ✓\nSegunda línea",
      added: false,
    });
    expect(prepareValue("pdf417", "")).toEqual({ ok: false, problem: { kind: "empty" } });
  });
});

describe("problemOfError", () => {
  it("reads the writer's error codes", () => {
    expect(problemOfError("Error 729: Input too long, requires too many codewords (maximum 1558) (retval: 5)")).toEqual({
      kind: "tooLong",
    });
    expect(problemOfError("Error 204: Invalid character in input (ISO/IEC 8859-1 only) (retval: 6)")).toEqual({
      kind: "characters",
      characters: [],
    });
    expect(problemOfError("Something else")).toEqual({ kind: "failed" });
  });
});

describe("readDrawing and svgMarkup", () => {
  const zint = `<?xml version="1.0" standalone="no"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg width="113" height="59" version="1.1" xmlns="http://www.w3.org/2000/svg">
 <desc>Zint Generated Symbol</desc>
 <g id="barcode" fill="#000000">
  <rect x="0" y="0" width="113" height="59" fill="#FFFFFF"/>
  <path d="M11 0h1v55h-1Z"/>
  <text x="6.1" y="58.6" text-anchor="end" font-family="OCRB, monospace" font-size="10">
   7
  </text>
 </g>
</svg>
`;

  it("keeps only the drawing", () => {
    expect(readDrawing(zint)).toEqual({
      width: 113,
      height: 59,
      content:
        '<g shape-rendering="crispEdges" fill="#000000"><rect x="0" y="0" width="113" height="59" fill="#FFFFFF"/><path d="M11 0h1v55h-1Z"/><text x="6.1" y="58.6" text-anchor="end" font-family="OCRB, \'OCR-B\', Menlo, Consolas, \'DejaVu Sans Mono\', monospace" font-size="10">7</text></g>',
    });
    expect(readDrawing("<svg></svg>")).toBeUndefined();
  });

  it("scales the drawing without changing its shape", () => {
    const drawing = { width: 10, height: 5, content: "<g/>" };
    expect(svgMarkup(drawing, 3)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="15" viewBox="0 0 10 5"><g/></svg>',
    );
  });
});

describe("PNG sizes", () => {
  it("uses whole pixels per bar", () => {
    expect(pngScale(113, 600)).toBe(5);
    expect(pngScale(900, 300)).toBe(1);
  });

  it("gives each target size its own scale", () => {
    expect(pngTargets.map((target) => pngScale(113, target) * 113)).toEqual([339, 565, 1243]);
    expect(pngTargets.map((target) => pngScale(14, target) * 14)).toEqual([294, 602, 1204]);
  });
});

describe("createBarcode", () => {
  it("makes barcodes that read back as the same value", async () => {
    const cases = [
      ["code128", "ABC-123 Niño", "Code128", "ABC-123 Niño"],
      ["ean13", "775018200012", "EAN13", "7750182000123"],
      ["ean8", "9638507", "EAN8", "96385074"],
      ["upca", "036000291452", "EAN13", "0036000291452"],
      ["code39", "abc-123", "Code39", "ABC-123"],
      ["itf14", "1540014128876", "ITF", "15400141288763"],
      ["datamatrix", "Año 2025 € ✓", "DataMatrix", "Año 2025 € ✓"],
      ["pdf417", "Envío a Lima, Perú", "PDF417", "Envío a Lima, Perú"],
    ] as const;
    for (const [format, input, read, text] of cases) {
      const barcode = await createBarcode(writer.writeBarcode, format, input);
      if (!barcode.ok) throw new Error(`${format} failed`);
      expect(await scan(barcode.drawing)).toEqual([{ format: read, text }]);
    }
  });

  it("writes the human-readable text under linear barcodes only", async () => {
    const ean = await createBarcode(writer.writeBarcode, "ean13", "7750182000123");
    const matrix = await createBarcode(writer.writeBarcode, "datamatrix", "7750182000123");
    if (!ean.ok || !matrix.ok) throw new Error("failed");
    expect([...ean.drawing.content.matchAll(/<text[^>]*>([^<]*)</g)].map((match) => match[1])).toEqual([
      "7",
      "750182",
      "000123",
    ]);
    expect(matrix.drawing.content).not.toContain("<text");
  });

  it("reports content that does not fit", async () => {
    expect(await createBarcode(writer.writeBarcode, "datamatrix", "x".repeat(3000))).toEqual({
      ok: false,
      problem: { kind: "tooLong" },
    });
    expect(await createBarcode(writer.writeBarcode, "pdf417", "x".repeat(2000))).toEqual({
      ok: false,
      problem: { kind: "tooLong" },
    });
    expect(await createBarcode(writer.writeBarcode, "ean13", "1")).toEqual({
      ok: false,
      problem: { kind: "length", digits: 13 },
    });
  });

  it("knows every format", () => {
    expect(formats.every(isFormat)).toBe(true);
    expect(isFormat("qr")).toBe(false);
  });
});

describe("fileName", () => {
  it("names the file after its content", () => {
    expect(fileName("7750182000123", "codigo-de-barras")).toBe("7750182000123");
    expect(fileName("Envío #42 / Lima", "codigo-de-barras")).toBe("Envio-42-Lima");
    expect(fileName("€€€", "codigo-de-barras")).toBe("codigo-de-barras");
    expect(fileName("a".repeat(60), "x")).toHaveLength(48);
  });
});
