import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { textWidth } from "./pdf-edit";
import { canPrint, lostCharacters, printableText, standardCharset, wrapText } from "./pdf-text";

describe("printableText", () => {
  it("keeps what Helvetica can print and swaps or simplifies the rest", async () => {
    const charset = await standardCharset();
    expect(printableText("AV. EJÉRCITO, MUÑOZ, PINGÜINO € “Ñandú” – —", charset)).toBe("AV. EJÉRCITO, MUÑOZ, PINGÜINO € “Ñandú” – —");
    expect(printableText("\u22125 % x\u200By\uFEFF", charset)).toBe("-5 % xy");
    expect(printableText("Łódź, Brașov, Hà Nội", charset)).toBe("?ódz, Brasov, Hà Noi");
    expect(printableText("Cáceres", charset)).toBe("Cáceres");
    expect(printableText("Café 😀 東京", charset)).toBe("Café ? ??");
    expect(printableText("uno\tdos\r\ntres", charset)).toBe("uno dos \ntres");
  });

  it("keeps every WinAnsi character beyond Latin-1", async () => {
    const charset = await standardCharset();
    const extra = "€ — – “ ” ‘ ’ … • ™ Œ œ Š š Ž ž Ÿ ƒ ‰ ‹ › † ‡ ˆ ˜";
    expect(printableText(extra, charset)).toBe(extra);
    expect(printableText("¡Año 2027! ¿Señor Güemes? «Ñandú» ½ °C", charset)).toBe("¡Año 2027! ¿Señor Güemes? «Ñandú» ½ °C");
  });
});

describe("canPrint", () => {
  it("tells whether a text needs no substitutions", async () => {
    const charset = await standardCharset();
    expect(canPrint("S/ 1,234.50", charset)).toBe(true);
    expect(canPrint("1.234,50\u00A0€", charset)).toBe(true);
    expect(canPrint("1\u202F234 €", charset)).toBe(true);
    expect(canPrint("₲ 10.000", charset)).toBe(false);
  });
});

describe("lostCharacters", () => {
  it("lists each character the PDF cannot show as written", async () => {
    const charset = await standardCharset();
    expect(lostCharacters("Diseño → 3 propuestas ✓ y otra → más", charset)).toEqual(["→", "✓"]);
    expect(lostCharacters("Łódź 1\u202F234 € – “ok”\tfin", charset)).toEqual(["Ł", "ź"]);
    expect(lostCharacters("Señora Güemes, 1.234,50 €", charset)).toEqual([]);
  });
});

describe("wrapText", () => {
  it("wraps at the width and splits words longer than a line", async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    const width = textWidth(font, "uno dos tres", 10);
    expect(wrapText("uno dos tres cuatro cinco", font, 10, width)).toEqual(["uno dos tres", "cuatro cinco"]);
    const long = wrapText("https://ejemplo.com/una/ruta/muy/larga/sin/espacios", font, 10, width);
    expect(long.length).toBeGreaterThan(1);
    expect(long.join("")).toBe("https://ejemplo.com/una/ruta/muy/larga/sin/espacios");
    expect(long.every((line) => textWidth(font, line, 10) <= width)).toBe(true);
    expect(wrapText("  ", font, 10, width)).toEqual([]);
  });

  it("measures lines the way pdf-lib draws them, without kerning", async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.TimesRoman);
    const line = "AVENIDA TAVARES";
    expect(font.widthOfTextAtSize(line, 10)).toBeLessThan(textWidth(font, line, 10));
    expect(wrapText(line, font, 10, font.widthOfTextAtSize(line, 10))).toEqual(["AVENIDA", "TAVARES"]);
  });
});
