import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { lostCharacters, winAnsiText } from "./charset";

describe("pdf-editor text for the standard font", () => {
  it("keeps Spanish, Portuguese and typographic characters", () => {
    const text = "Ñandú — «ação» “50 €” œ ¿Qué? ¡Sí! ‰ ™";
    expect(winAnsiText(text)).toBe(text);
  });

  it("marks what the font cannot draw and drops invisible characters", () => {
    expect(winAnsiText("Łódź 東京")).toBe("?ód? ??");
    expect(winAnsiText("a​b\u0007c\td\r\ne")).toBe("abc d\ne");
    expect(winAnsiText("café")).toBe("café");
    expect(lostCharacters(["Łódź", "東京 Ł", "Ñandú"])).toEqual(["Ł", "ź", "東", "京"]);
  });

  it("matches the characters Helvetica can draw", async () => {
    const font = await (await PDFDocument.create()).embedFont(StandardFonts.Helvetica);
    const supported = new Set(font.getCharacterSet());
    const mismatches: string[] = [];
    for (let code = 0x20; code <= 0xffff; code += 1) {
      if (code >= 0xd800 && code <= 0xdfff) continue;
      const char = String.fromCodePoint(code);
      if (/[\p{Cc}\p{Cf}]/u.test(char) || char.normalize("NFC") !== char) continue;
      if ((winAnsiText(char) === char) !== supported.has(code)) mismatches.push(code.toString(16));
    }
    expect(mismatches).toEqual([]);
  });
});
