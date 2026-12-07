import * as mupdf from "mupdf";
import { AnnotationFlags, PDFDocument, PDFHexString, PDFName, PDFString } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { extractText } from "~/lib/mupdf/text";
import { readPdfFormFields } from "./form";
import { emptyMeta, exportEditedPdf, type PageItem, zeroCrop } from "./logic";

const page: PageItem = { id: "p0", source: { kind: "base", pageIndex: 0 }, rotation: 0, crop: zeroCrop };
const company = "topmostSubform[0].Page1[0].razonSocial[0]";

async function sampleForm() {
  const doc = await PDFDocument.create();
  const sheet = doc.addPage([600, 800]);
  const form = doc.getForm();
  const name = form.createTextField(company);
  name.setText("Inicial");
  name.addToPage(sheet, { x: 50, y: 700, width: 220, height: 24 });
  const code = form.createTextField("f1_02");
  code.acroField.dict.set(PDFName.of("TU"), PDFHexString.fromText("Código postal"));
  code.setMaxLength(5);
  code.addToPage(sheet, { x: 50, y: 650, width: 120, height: 24 });
  form.createCheckBox("acepto").addToPage(sheet, { x: 50, y: 610, width: 16, height: 16 });
  const country = form.createDropdown("pais");
  country.addOptions(["PE", "MX", "CO"]);
  country.select("PE");
  country.addToPage(sheet, { x: 50, y: 560, width: 120, height: 24 });
  const plan = form.createRadioGroup("plan");
  plan.addOptionToPage("mensual", sheet, { x: 50, y: 520, width: 14, height: 14 });
  plan.addOptionToPage("anual", sheet, { x: 100, y: 520, width: 14, height: 14 });
  return doc.save();
}

async function trickyForm() {
  const doc = await PDFDocument.create();
  const sheet = doc.addPage([600, 800]);
  const form = doc.getForm();
  const shown = form.createTextField("visible");
  shown.setText("Se ve");
  shown.addToPage(sheet, { x: 50, y: 700, width: 200, height: 24 });
  const hidden = form.createTextField("oculto");
  hidden.setText("No se ve");
  hidden.addToPage(sheet, { x: 50, y: 650, width: 200, height: 24 });
  hidden.acroField.getWidgets()[0].setFlagTo(AnnotationFlags.Hidden, true);
  const signature = doc.context.register(
    doc.context.obj({ Type: "Annot", Subtype: "Widget", FT: "Sig", T: PDFString.of("firma"), Rect: [50, 500, 250, 560], P: sheet.ref, F: 4 }),
  );
  sheet.node.addAnnot(signature);
  form.acroForm.addField(signature);
  return doc.save();
}

function spot(x: number, y: number, width: number, height: number) {
  return { page: 0, rect: { x: x - 0.5, y: y - 0.5, width: width + 1, height: height + 1 } };
}

function inspect<T>(bytes: Uint8Array, read: (document: mupdf.PDFDocument) => T) {
  const document = mupdf.Document.openDocument(bytes, "application/pdf").asPDF();
  if (!document) throw new Error("not a PDF");
  try {
    return read(document);
  } finally {
    document.destroy();
  }
}

function shownText(bytes: Uint8Array) {
  return inspect(bytes, (document) => {
    const list = document.loadPage(0).toDisplayList(true);
    const text = list.toStructuredText("preserve-whitespace");
    const result = text.asText();
    text.destroy();
    list.destroy();
    return result;
  });
}

function widgets(bytes: Uint8Array) {
  return inspect(bytes, (document) => document.loadPage(0).getWidgets().length);
}

async function looks(bytes: Uint8Array) {
  const form = (await PDFDocument.load(bytes)).getForm();
  return Object.fromEntries(form.getFields().map((field) => [field.getName(), String(field.acroField.getWidgets()[0].getNormalAppearance())]));
}

describe("pdf-editor forms", () => {
  it("lists fields with a readable label and keeps the real name for saving", async () => {
    expect(await readPdfFormFields(await sampleForm())).toEqual([
      {
        kind: "text",
        name: company,
        label: "Razon social",
        labelled: false,
        value: "Inicial",
        multiline: false,
        place: spot(50, 700, 220, 24),
      },
      {
        kind: "text",
        name: "f1_02",
        label: "Código postal",
        labelled: true,
        value: "",
        multiline: false,
        maxLength: 5,
        place: spot(50, 650, 120, 24),
      },
      { kind: "checkbox", name: "acepto", label: "Acepto", labelled: false, checked: false, place: spot(50, 610, 16, 16) },
      {
        kind: "select",
        name: "pais",
        label: "Pais",
        labelled: false,
        value: "PE",
        options: ["PE", "MX", "CO"],
        place: spot(50, 560, 120, 24),
      },
      {
        kind: "select",
        name: "plan",
        label: "Plan",
        labelled: false,
        value: "",
        options: ["mensual", "anual"],
        place: spot(50, 520, 64, 14),
      },
    ]);
  });

  it("fills fields, keeps them editable and leaves untouched ones as they were", async () => {
    const original = await sampleForm();
    const bytes = await exportEditedPdf({
      baseBytes: original,
      pages: [page],
      annotations: [],
      meta: emptyMeta,
      formValues: { [company]: "ACME — Łódź", f1_02: "1500012", acepto: true, pais: "PE", plan: "anual" },
    });
    const fields = await readPdfFormFields(bytes);
    expect(fields.map((field) => (field.kind === "checkbox" ? field.checked : field.value))).toEqual(["ACME — ?ódz", "15000", true, "PE", "anual"]);
    expect(shownText(bytes)).toContain("ACME — ?ódz");
    expect(widgets(bytes)).toBe(6);
    const before = await looks(original);
    const after = await looks(bytes);
    expect(after.pais).toBe(before.pais);
    expect(after[company]).not.toBe(before[company]);
  });

  it("turns fields into page content when flattening", async () => {
    const bytes = await exportEditedPdf({
      baseBytes: await sampleForm(),
      pages: [page],
      annotations: [],
      meta: emptyMeta,
      formValues: { f1_02: "15000", acepto: true },
      flattenForm: true,
    });
    expect(await readPdfFormFields(bytes)).toEqual([]);
    expect(widgets(bytes)).toBe(0);
    expect((await PDFDocument.load(bytes)).catalog.has(PDFName.of("AcroForm"))).toBe(false);
    const [text] = await extractText(bytes);
    expect(text).toContain("Inicial");
    expect(text).toContain("15000");
  });

  it("flattens hidden fields and empty signature boxes without showing them", async () => {
    const bytes = await exportEditedPdf({ baseBytes: await trickyForm(), pages: [page], annotations: [], meta: emptyMeta, flattenForm: true });
    const [text] = await extractText(bytes);
    expect(text).toContain("Se ve");
    expect(text).not.toContain("No se ve");
    expect(widgets(bytes)).toBe(0);
  });
});
