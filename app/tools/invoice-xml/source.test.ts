import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { declaredEncoding, decodeXml, isZip, maxXmlBytes, readSources } from "./source";

const text = "<r>AV. EJÉRCITO 1250, MUÑOZ, PACÍFICO € 5</r>";

function latin1(value: string) {
  return Uint8Array.from([...value].map((character) => {
    const code = character.codePointAt(0) ?? 0;
    return code === 0x20ac ? 0x80 : code;
  }));
}

function utf16(value: string, littleEndian: boolean, bom: boolean) {
  const bytes = new Uint8Array(value.length * 2 + (bom ? 2 : 0));
  const view = new DataView(bytes.buffer);
  if (bom) view.setUint16(0, 0xfeff, littleEndian);
  for (let index = 0; index < value.length; index += 1) view.setUint16((bom ? 2 : 0) + index * 2, value.charCodeAt(index), littleEndian);
  return bytes;
}

describe("declaredEncoding", () => {
  it("reads the encoding from the XML declaration", () => {
    expect(declaredEncoding(strToU8('<?xml version="1.0" encoding="ISO-8859-1"?><r/>'))).toBe("ISO-8859-1");
    expect(declaredEncoding(strToU8("<?xml version='1.0' encoding='utf-8' standalone='no'?><r/>"))).toBe("utf-8");
    expect(declaredEncoding(strToU8('<?xml version="1.0"?><r encoding="latin1"/>'))).toBeUndefined();
    expect(declaredEncoding(strToU8("<r/>"))).toBeUndefined();
  });
});

describe("decodeXml", () => {
  it("decodes UTF-8 with or without a declaration and a byte order mark", () => {
    const declared = `<?xml version="1.0" encoding="UTF-8"?>${text}`;
    expect(decodeXml(strToU8(declared))).toBe(declared);
    expect(decodeXml(strToU8(text))).toBe(text);
    expect(decodeXml(new Uint8Array([0xef, 0xbb, 0xbf, ...strToU8(text)]))).toBe(text);
  });

  it("decodes ISO-8859-1 and windows-1252 as declared", () => {
    for (const label of ["ISO-8859-1", "iso-8859-1", "latin1", "windows-1252"]) {
      const xml = `<?xml version="1.0" encoding="${label}"?>${text}`;
      expect(decodeXml(latin1(xml))).toBe(xml);
    }
  });

  it("reads UTF-8 bytes even when the declaration says ISO-8859-1", () => {
    const xml = `<?xml version="1.0" encoding="ISO-8859-1"?>${text}`;
    expect(decodeXml(strToU8(xml))).toBe(xml);
  });

  it("falls back to windows-1252 when the bytes are not UTF-8", () => {
    expect(decodeXml(latin1(text))).toBe(text);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>${text}`;
    expect(decodeXml(latin1(xml))).toBe(xml);
    const unknown = `<?xml version="1.0" encoding="x-desconocida"?>${text}`;
    expect(decodeXml(latin1(unknown))).toBe(unknown);
  });

  it("decodes UTF-16 in both byte orders", () => {
    const xml = `<?xml version="1.0" encoding="UTF-16"?>${text}`;
    expect(decodeXml(utf16(xml, true, true))).toBe(xml);
    expect(decodeXml(utf16(xml, false, true))).toBe(xml);
    expect(decodeXml(utf16(xml, true, false))).toBe(xml);
    expect(decodeXml(utf16(xml, false, false))).toBe(xml);
  });
});

describe("readSources", () => {
  it("reads a single XML file", () => {
    expect(readSources("F001-1.xml", strToU8(text))).toEqual([{ name: "F001-1.xml", text }]);
  });

  it("reads every XML inside a ZIP, in folders too, and skips the rest", () => {
    const zip = zipSync({
      "20987654326-01-F001-00000482.xml": strToU8("<a/>"),
      "R-20987654326-01-F001-00000482.XML": latin1(`<?xml version="1.0" encoding="ISO-8859-1"?>${text}`),
      "noviembre/FV1045.xml": strToU8("<b/>"),
      "noviembre/FV1045.pdf": strToU8("%PDF-1.7"),
      "__MACOSX/noviembre/._FV1045.xml": strToU8("basura"),
      "noviembre/._FV1046.xml": strToU8("basura"),
      "noviembre/": new Uint8Array(0),
    });
    const sources = readSources("facturas.zip", zip);
    expect(sources).toEqual([
      { name: "20987654326-01-F001-00000482.xml", container: "facturas.zip", text: "<a/>" },
      {
        name: "R-20987654326-01-F001-00000482.XML",
        container: "facturas.zip",
        text: `<?xml version="1.0" encoding="ISO-8859-1"?>${text}`,
      },
      { name: "FV1045.xml", container: "facturas.zip", text: "<b/>" },
    ]);
  });

  it("explains an empty or damaged ZIP", () => {
    expect(readSources("vacio.zip", zipSync({}))).toEqual([{ name: "vacio.zip", problem: "emptyZip" }]);
    expect(readSources("solo-pdf.zip", zipSync({ "factura.pdf": strToU8("%PDF-1.7") }))).toEqual([
      { name: "solo-pdf.zip", problem: "emptyZip" },
    ]);
    const cut = zipSync({ "factura.xml": strToU8(text.repeat(50)) }).slice(0, 60);
    expect(readSources("cortado.zip", cut)).toEqual([{ name: "cortado.zip", problem: "brokenZip" }]);
  });

  it("refuses files that are too big to be an invoice", () => {
    expect(readSources("enorme.xml", new Uint8Array(maxXmlBytes + 1))).toEqual([{ name: "enorme.xml", problem: "tooBig" }]);
    const zip = zipSync(
      { "enorme.xml": new Uint8Array(maxXmlBytes + 1).fill(0x20), "chica.xml": strToU8("<a/>") },
      { level: 1 },
    );
    expect(readSources("lote.zip", zip)).toEqual([
      { name: "chica.xml", container: "lote.zip", text: "<a/>" },
      { name: "enorme.xml", container: "lote.zip", problem: "tooBig" },
    ]);
  });

  it("recognizes ZIP files by their signature, not by their name", () => {
    expect(isZip(zipSync({ "a.xml": strToU8("<a/>") }))).toBe(true);
    expect(isZip(zipSync({}))).toBe(true);
    expect(isZip(strToU8("PK no es un zip"))).toBe(false);
    expect(readSources("factura.zip", strToU8("<r/>"))).toEqual([{ name: "factura.zip", text: "<r/>" }]);
  });
});
