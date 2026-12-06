import { strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import {
  buildZipArchive,
  buildZipTree,
  decodeZipEntryName,
  entryCodeLanguage,
  entryKind,
  looksLikeHtml,
  previewText,
  readZipArchive,
  safeEntryPath,
} from "./logic";

describe("zip-files logic", () => {
  it("sanitizes unsafe zip-slip paths cleanly", () => {
    expect(safeEntryPath("../../etc/passwd")).toBe("etc/passwd");
    expect(safeEntryPath("docs\\./report.pdf")).toBe("docs/report.pdf");
    expect(safeEntryPath("///")).toBe("file");
  });

  it("normalizes macOS NFD accents and decodes CP437 / UTF-8 mojibake filenames", () => {
    // macOS NFD decomposed "Código"
    expect(decodeZipEntryName("Co\u0301digo Acceso.txt")).toBe("Código Acceso.txt");
    // UTF-8 bytes misread as Latin-1 ("Código")
    expect(decodeZipEntryName("C\u00c3\u00b3digo Acceso.txt")).toBe("Código Acceso.txt");
    // CP437 0xA2 = ó, 0xA4 = ñ
    expect(decodeZipEntryName("C\u00a2digo Espa\u00a4a.txt")).toBe("Código España.txt");
  });

  it("packs, deduplicates names, and unpacks entries cleanly", () => {
    const zipBytes = buildZipArchive([
      { path: "notes.txt", data: strToU8("hello") },
      { path: "notes.txt", data: strToU8("second") },
      { path: "photos/cat.png", data: Uint8Array.from([1, 2, 3]) },
    ]);
    const entries = readZipArchive(zipBytes);
    expect(entries.map((e) => e.path)).toEqual(["notes (2).txt", "notes.txt", "photos/cat.png"]);
    expect(entryKind("photos/cat.png")).toBe("image");
    expect(entryKind("notes.txt")).toBe("text");
    expect(previewText(entries[1].data)).toEqual({ text: "hello", truncated: false });
  });

  it("builds a folder-first explorer tree and detects code/HTML previews", () => {
    const entries = [
      { id: "1", path: "z.txt", data: strToU8("plain"), kind: "text" as const },
      { id: "2", path: "emails/order.html", data: strToU8("<html><body>Hi</body></html>"), kind: "text" as const },
      { id: "3", path: "emails/data.json", data: strToU8('{"ok":true}'), kind: "text" as const },
    ];
    const tree = buildZipTree(entries);
    expect(tree[0].type).toBe("folder");
    if (tree[0].type === "folder") {
      expect(tree[0].name).toBe("emails");
      expect(tree[0].count).toBe(2);
      expect(tree[0].children.map((c) => c.name)).toEqual(["data.json", "order.html"]);
    }
    expect(tree[1].type).toBe("file");
    expect(entryCodeLanguage("emails/data.json")).toBe("json");
    expect(looksLikeHtml("template.txt", "<!doctype html><html><body>Hola</body></html>")).toBe(true);
    expect(looksLikeHtml("notes.txt", "Just plain text")).toBe(false);
  });
});
