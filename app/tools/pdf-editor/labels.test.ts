import { PDFDocument, PDFHexString, PDFName, StandardFonts } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { readPdfFormFields } from "./form";
import { labelFields, nearbyLabel, pageWords, tidyName, type Word } from "./labels";

function word(text: string, x: number, y: number): Word {
  return { text, x, y, width: text.length * 6, height: 10 };
}

describe("pdf-editor field labels", () => {
  it("turns technical field names into readable ones", () => {
    expect(tidyName("topmostSubform[0].Page1[0].razonSocial[0]")).toBe("Razon social");
    expect(tidyName("fecha_de_nacimiento")).toBe("Fecha de nacimiento");
    expect(tidyName("Nombre-Completo")).toBe("Nombre completo");
    expect(tidyName("DNI")).toBe("DNI");
    expect(tidyName("[0]")).toBe("[0]");
  });

  it("finds the words printed next to a field", () => {
    expect(nearbyLabel({ x: 200, y: 700, width: 200, height: 20 }, "text", [word("Nombre", 50, 705), word("completo:", 92, 705)], [])).toBe(
      "Nombre completo",
    );
    expect(
      nearbyLabel({ x: 50, y: 600, width: 12, height: 12 }, "checkbox", [word("Acepto", 70, 601), word("los", 110, 601), word("términos", 132, 601)], []),
    ).toBe("Acepto los términos");
    expect(nearbyLabel({ x: 50, y: 500, width: 200, height: 20 }, "text", [word("Dirección", 50, 525)], [])).toBe("Dirección");
  });

  it("does not borrow the label of the field next to it", () => {
    const first = { x: 120, y: 400, width: 80, height: 20 };
    const second = { x: 220, y: 400, width: 80, height: 20 };
    expect(nearbyLabel(first, "text", [word("Teléfono", 50, 405)], [second])).toBe("Teléfono");
    expect(nearbyLabel(second, "text", [word("Teléfono", 50, 405)], [first])).toBeUndefined();
  });

  it("reads labels from the page, prefers the tooltip and numbers repeated ones", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const sheet = doc.addPage([600, 800]);
    const form = doc.getForm();
    const rows = ["Nombres y apellidos", "Firma", "Firma", "Otro texto"];
    rows.forEach((label, index) => {
      const y = 700 - index * 50;
      sheet.drawText(label, { x: 50, y: y + 6, size: 11, font });
      form.createTextField(`f1_0${index + 1}[0]`).addToPage(sheet, { x: 200, y, width: 300, height: 22 });
    });
    form.getTextField("f1_04[0]").acroField.dict.set(PDFName.of("TU"), PDFHexString.fromText("Correo electrónico"));
    const bytes = await doc.save();
    const task = getDocument({ data: bytes.slice(), verbosity: 0 });
    const pdf = await task.promise;
    const fields = await labelFields(await readPdfFormFields(bytes), (index) => pageWords(pdf, index));
    await task.destroy();
    expect(fields.map((field) => field.label)).toEqual(["Nombres y apellidos", "Firma", "Firma 2", "Correo electrónico"]);
    expect(fields.map((field) => field.name)).toEqual(["f1_01[0]", "f1_02[0]", "f1_03[0]", "f1_04[0]"]);
  });
});
