import { strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { buildZipArchive, entryKind, previewText, readZipArchive, safeEntryPath } from "./logic";

describe("zip-files logic", () => {
  it("sanitizes unsafe zip-slip paths cleanly", () => {
    expect(safeEntryPath("../../etc/passwd")).toBe("etc/passwd");
    expect(safeEntryPath("docs\\./report.pdf")).toBe("docs/report.pdf");
    expect(safeEntryPath("///")).toBe("file");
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
});
