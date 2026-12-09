import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { mergePdfs } from "./logic";

async function formPdf(name: string) {
  const document = await PDFDocument.create();
  const page = document.addPage([400, 400]);
  const form = document.getForm();
  const field = form.createTextField("nombre");
  field.addToPage(page, { x: 40, y: 300, width: 300, height: 24 });
  field.setText(name);
  const agree = form.createCheckBox("acepto");
  agree.addToPage(page, { x: 40, y: 250, width: 16, height: 16 });
  agree.check();
  const region = form.createDropdown("departamento");
  region.addOptions(["Arequipa", "Cusco", "Lima"]);
  region.addToPage(page, { x: 40, y: 200, width: 200, height: 24 });
  region.select("Cusco");
  return document.save();
}

async function pdfWithPages(widths: number[]) {
  const document = await PDFDocument.create();
  for (const width of widths) document.addPage([width, 400]);
  return document.save();
}

describe("mergePdfs", () => {
  it("keeps every page, in the order of the files", async () => {
    const merged = await PDFDocument.load(await mergePdfs([await pdfWithPages([100, 110]), await pdfWithPages([200])]));
    expect(merged.getPages().map((page) => page.getWidth())).toEqual([100, 110, 200]);
  });

  it("keeps the form fields of every file with their values, renaming the ones that clash", async () => {
    const merged = await PDFDocument.load(await mergePdfs([await formPdf("Ana Torres"), await pdfWithPages([300]), await formPdf("Luis Rojas")]));
    const form = merged.getForm();
    expect(merged.getPageCount()).toBe(3);
    expect(form.getFields().map((field) => field.getName())).toEqual(["nombre", "acepto", "departamento", "nombre_2", "acepto_2", "departamento_2"]);
    expect(form.getTextField("nombre").getText()).toBe("Ana Torres");
    expect(form.getTextField("nombre_2").getText()).toBe("Luis Rojas");
    expect(form.getCheckBox("acepto_2").isChecked()).toBe(true);
    expect(form.getDropdown("departamento_2").getSelected()).toEqual(["Cusco"]);
  });

  it("refuses a file that is not a PDF", async () => {
    await expect(mergePdfs([new TextEncoder().encode("hola")])).rejects.toThrow();
  });
});
