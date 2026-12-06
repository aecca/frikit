import * as mupdf from "mupdf";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { inspectPdf, protectPdf, unlockPdf } from "./document";

async function textPdf() {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  document.addPage([300, 300]).drawText("Contrato de alquiler", { x: 40, y: 200, size: 14, font });
  document.addPage([300, 300]);
  return document.save();
}

function encrypt(data: Uint8Array, options: Record<string, string>) {
  const document = mupdf.Document.openDocument(data, "application/pdf").asPDF();
  if (!document) throw new Error("not a PDF");
  const saved = document.saveToBuffer(options).asUint8Array().slice();
  document.destroy();
  return saved;
}

function faultOf(work: Promise<unknown>) {
  return work.then(
    () => "none",
    (error: unknown) => (error as { fault?: string }).fault ?? "unknown",
  );
}

describe("inspectPdf", () => {
  it("tells apart open, restricted and password-protected files", async () => {
    const plain = await textPdf();
    expect(inspectPdf(plain)).toEqual({ lock: "none", pages: 2 });
    const restricted = encrypt(plain, { encrypt: "aes-128", "owner-password": "dueño", permissions: "-3392" });
    expect(inspectPdf(restricted)).toEqual({ lock: "restrictions", pages: 2 });
    const locked = encrypt(plain, { encrypt: "aes-256", "user-password": "clave", "owner-password": "clave" });
    expect(inspectPdf(locked)).toEqual({ lock: "password", pages: null });
  });

  it("reports damaged files as broken", async () => {
    const plain = await textPdf();
    for (const data of [new Uint8Array(), new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<< /Type"), plain.slice(0, 300)]) {
      expect(() => inspectPdf(data)).toThrow("broken");
    }
  });
});

describe("protectPdf", () => {
  it("encrypts with AES-256 and the same password for every right", async () => {
    const protectedPdf = await protectPdf(await textPdf(), "a,b=c d");
    const document = mupdf.Document.openDocument(protectedPdf, "application/pdf");
    expect(document.needsPassword()).toBe(true);
    expect(document.authenticatePassword("a,b")).toBe(0);
    expect(document.authenticatePassword("a,b=c d")).toBe(6);
    expect(document.getMetaData(mupdf.Document.META_ENCRYPTION)).toMatch(/AES/);
    expect(document.hasPermission("print")).toBe(true);
    expect(document.countPages()).toBe(2);
  });

  it("refuses a file that already asks for a password", async () => {
    const locked = encrypt(await textPdf(), { encrypt: "aes-256", "user-password": "x", "owner-password": "x" });
    expect(await faultOf(protectPdf(locked, "nueva"))).toBe("password");
  });
});

describe("unlockPdf", () => {
  it("removes the password when it is right, whatever the accents' form", async () => {
    const locked = await protectPdf(await textPdf(), "contraseña");
    expect(await faultOf(unlockPdf(locked, undefined))).toBe("password");
    expect(await faultOf(unlockPdf(locked, "contrasena"))).toBe("wrong-password");
    const open = await unlockPdf(locked, "contraseña".normalize("NFD"));
    expect(inspectPdf(open)).toEqual({ lock: "none", pages: 2 });
  });

  it("removes restrictions without asking for anything", async () => {
    const restricted = encrypt(await textPdf(), { encrypt: "rc4-128", "owner-password": "secreto", permissions: "-3392" });
    const open = await unlockPdf(restricted, undefined);
    expect(inspectPdf(open)).toEqual({ lock: "none", pages: 2 });
    const document = mupdf.Document.openDocument(open, "application/pdf");
    expect(document.loadPage(0).toStructuredText("").asText()).toContain("Contrato de alquiler");
  });
});
