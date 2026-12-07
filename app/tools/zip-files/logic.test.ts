import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readArchive, type ArchiveRecord } from "./archive";
import {
  archiveContents,
  buildZipTree,
  countLines,
  entryCodeLanguage,
  entryKind,
  extractionPlan,
  folderName,
  folderWriter,
  freeFolderName,
  isEncrypted,
  knownProblem,
  looksLikeHtml,
  methodName,
  previewText,
  safeEntryPath,
  shouldStore,
  uniquePaths,
  type DirectoryLike,
  type ZipEntry,
} from "./logic";

type Node = { kind: "folder"; children: Map<string, Node> } | { kind: "file"; data: Uint8Array };

function fakeFolder(node: Extract<Node, { kind: "folder" }> = { kind: "folder", children: new Map() }): DirectoryLike & { node: typeof node } {
  return {
    node,
    async getDirectoryHandle(name, options) {
      const found = node.children.get(name);
      if (found?.kind === "file") throw new DOMException("file", "TypeMismatchError");
      if (found) return fakeFolder(found);
      if (!options?.create) throw new DOMException("missing", "NotFoundError");
      const created: Node = { kind: "folder", children: new Map() };
      node.children.set(name, created);
      return fakeFolder(created);
    },
    async getFileHandle(name) {
      if (name.includes(":")) throw new TypeError("Name is not allowed.");
      return {
        async createWritable() {
          let written: Uint8Array = new Uint8Array(0);
          return {
            async write(data: Uint8Array) {
              written = data;
            },
            async close() {
              node.children.set(name, { kind: "file", data: written });
            },
            async abort() {},
          };
        },
      };
    },
  };
}

function listing(node: Node, prefix = ""): string[] {
  if (node.kind === "file") return [`${prefix} (${node.data.length})`];
  if (node.children.size === 0) return prefix ? [`${prefix}/`] : [];
  return [...node.children].flatMap(([name, child]) => listing(child, prefix ? `${prefix}/${name}` : name)).sort();
}

function fileEntry(path: string, data = strToU8(path)): ZipEntry {
  return { id: path, path, size: data.length, modified: null, kind: entryKind(path), source: { type: "file", data } };
}

describe("zip-files logic", () => {
  it("cleans unsafe paths", () => {
    expect(safeEntryPath("../../etc/passwd")).toBe("etc/passwd");
    expect(safeEntryPath("docs\\./report.pdf")).toBe("docs/report.pdf");
    expect(safeEntryPath("C:\\Users\\Ana\\nota.txt")).toBe("Users/Ana/nota.txt");
    expect(safeEntryPath("Co\u0301digo.txt")).toBe("Código.txt");
    expect(safeEntryPath("///")).toBe("file");
  });

  it("lists archive files and folders, skipping macOS leftovers", async () => {
    const bytes = zipSync({
      "fotos/": new Uint8Array(0),
      "fotos/playa.jpg": Uint8Array.from([1, 2, 3]),
      "vacia/": new Uint8Array(0),
      "__MACOSX/fotos/._playa.jpg": Uint8Array.from([0]),
      "fotos/.DS_Store": Uint8Array.from([0]),
      "léeme.txt": strToU8("hola"),
    });
    const blob = new Blob([bytes]);
    const read = await readArchive(blob);
    const records: ArchiveRecord[] = "records" in read ? read.records : [];
    const { entries, folders } = archiveContents(blob, records, "a");
    expect(entries.map((entry) => [entry.path, entry.kind, entry.size])).toEqual([
      ["fotos/playa.jpg", "image", 3],
      ["léeme.txt", "text", 4],
    ]);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(2);
    expect(folders.map((folder) => folder.path)).toEqual(["fotos", "vacia"]);
    expect(entries.map(isEncrypted)).toEqual([false, false]);
    expect(entries.map(knownProblem)).toEqual([null, null]);
    expect(entries.map(shouldStore)).toEqual([false, false]);
    expect(shouldStore(fileEntry("foto.JPG"))).toBe(true);
    expect(shouldStore(fileEntry("notas.txt"))).toBe(false);
  });

  it("names copies like the system does", () => {
    expect(uniquePaths(["notas.txt", "Notas.txt", "datos.v2/README", "datos.v2/readme", ".env", ".env"])).toEqual([
      "notas.txt",
      "Notas (2).txt",
      "datos.v2/README",
      "datos.v2/readme (2)",
      ".env",
      ".env (2)",
    ]);
  });

  it("builds a folder-first tree that keeps empty folders", () => {
    const tree = buildZipTree(
      [fileEntry("z.txt", strToU8("plain")), fileEntry("emails/order.html", strToU8("<html></html>")), fileEntry("emails/data.json", strToU8("{}"))],
      [{ path: "emails", modified: null }, { path: "vacia/sub", modified: null }],
    );
    expect(tree.map((node) => node.name)).toEqual(["emails", "vacia", "z.txt"]);
    const [emails, empty] = tree;
    expect(emails.type === "folder" && [emails.count, emails.totalBytes, emails.children.map((child) => child.name)]).toEqual([
      2,
      15,
      ["data.json", "order.html"],
    ]);
    expect(empty.type === "folder" && [empty.count, empty.children.map((child) => child.name)]).toEqual([0, ["sub"]]);
  });

  it("detects previews and counts lines", () => {
    expect(entryCodeLanguage("emails/data.json")).toBe("json");
    expect(looksLikeHtml("template.txt", "<!doctype html><html><body>Hola</body></html>")).toBe(true);
    expect(looksLikeHtml("notes.txt", "Just plain text")).toBe(false);
    expect(previewText(strToU8("hola"))).toEqual({ text: "hola", truncated: false });
    expect(previewText(Uint8Array.from([0x41, 0xf1, 0x6f])).text).toBe("Año");
    expect(countLines(strToU8(""))).toBe(0);
    expect(countLines(strToU8("uno"))).toBe(1);
    expect(countLines(strToU8("uno\ndos\n"))).toBe(2);
    expect(countLines(strToU8("uno\r\ndos\r\ntres"))).toBe(3);
    expect(methodName(12)).toBe("BZip2");
    expect(methodName(77)).toBe("#77");
  });

  it("plans the folder to extract into", () => {
    expect(extractionPlan("fotos", ["viaje/a.jpg", "viaje/b/c.jpg", "viaje"])).toEqual({ folder: "viaje", strip: "viaje/" });
    expect(extractionPlan("fotos", ["a.jpg", "viaje/b.jpg"])).toEqual({ folder: "fotos", strip: "" });
    expect(extractionPlan("fotos", ["viaje"])).toEqual({ folder: "fotos", strip: "" });
    expect(folderName('informe: "final"?. ', "archivos")).toBe("informe- -final--");
    expect(folderName("...", "archivos")).toBe("archivos");
  });

  it("finds a free folder and writes files inside it", async () => {
    const root = fakeFolder();
    await root.getDirectoryHandle("fotos", { create: true });
    root.node.children.set("fotos (2)", { kind: "file", data: new Uint8Array(1) });
    const name = await freeFolderName(root, "fotos");
    expect(name).toBe("fotos (3)");
    const writer = folderWriter(await root.getDirectoryHandle(name, { create: true }));
    await writer.file("Año 2026/Señal.txt", strToU8("hola"));
    await writer.file("Año 2026/Informe/resumen.csv", strToU8("a;b"));
    await writer.folder("vacia");
    await expect(writer.file("raro/a:b.txt", strToU8("x"))).rejects.toThrow("Name is not allowed.");
    const target = root.node.children.get(name);
    expect(target && listing(target)).toEqual(["Año 2026/Informe/resumen.csv (3)", "Año 2026/Señal.txt (4)", "raro/", "vacia/"]);
  });
});
