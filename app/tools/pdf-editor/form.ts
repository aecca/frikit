import {
  concatTransformationMatrix,
  drawObject,
  PDFArray,
  PDFBool,
  PDFCheckBox,
  PDFDict,
  type PDFDocument,
  PDFDropdown,
  type PDFField,
  type PDFFont,
  PDFForm,
  PDFHexString,
  PDFName,
  PDFNumber,
  type PDFObject,
  PDFOptionList,
  type PDFPage,
  PDFRadioGroup,
  PDFRef,
  PDFStream,
  PDFString,
  PDFTextField,
  type PDFWidgetAnnotation,
  popGraphicsState,
  pushGraphicsState,
} from "pdf-lib";
import type { Box } from "~/lib/geometry";
import { loadPdf } from "~/lib/pdf-edit";
import { charsetOf, printableText } from "~/lib/pdf-text";
import { forgetAnnotations } from "./arrange";
import { tidyName } from "./labels";

type FieldPlace = { page: number; rect: Box };

type FieldValue =
  | { kind: "text"; value: string; multiline: boolean; maxLength?: number }
  | { kind: "checkbox"; checked: boolean }
  | { kind: "select"; value: string; options: string[] };

export type PdfFormField = FieldValue & { name: string; label: string; labelled: boolean; place?: FieldPlace };

export type FormFieldValues = Record<string, string | boolean>;

type Owner = { ref: PDFRef; page: PDFPage; index: number };

const hiddenFlags = 2 | 32;
const name = (key: string) => PDFName.of(key);

function widgetOwners(doc: PDFDocument) {
  const owners = new Map<PDFDict, Owner>();
  doc.getPages().forEach((page, index) => {
    const annots = page.node.Annots();
    for (let position = 0; annots && position < annots.size(); position += 1) {
      const ref = annots.get(position);
      const dict = ref instanceof PDFRef ? doc.context.lookup(ref) : undefined;
      if (ref instanceof PDFRef && dict instanceof PDFDict) owners.set(dict, { ref, page, index });
    }
  });
  return owners;
}

function rectOf(widget: PDFWidgetAnnotation): Box {
  const { x, y, width, height } = widget.getRectangle();
  return { x: Math.min(x, x + width), y: Math.min(y, y + height), width: Math.abs(width), height: Math.abs(height) };
}

function union(boxes: Box[]): Box {
  const left = Math.min(...boxes.map((box) => box.x));
  const bottom = Math.min(...boxes.map((box) => box.y));
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const top = Math.max(...boxes.map((box) => box.y + box.height));
  return { x: left, y: bottom, width: right - left, height: top - bottom };
}

function placeOf(field: PDFField, owners: Map<PDFDict, Owner>): FieldPlace | undefined {
  const spots = field.acroField.getWidgets().flatMap((widget) => {
    const owner = owners.get(widget.dict);
    return owner ? [{ page: owner.index, rect: rectOf(widget) }] : [];
  });
  const [first] = spots;
  if (!first) return undefined;
  return { page: first.page, rect: union(spots.filter((spot) => spot.page === first.page).map((spot) => spot.rect)) };
}

function tooltipOf(field: PDFField) {
  const value = field.acroField.dict.lookup(name("TU"));
  const text = value instanceof PDFString || value instanceof PDFHexString ? value.decodeText() : "";
  return text.replace(/\s+/g, " ").trim();
}

function valueOf(field: PDFField): FieldValue | undefined {
  if (field instanceof PDFTextField) {
    return { kind: "text", value: field.getText() ?? "", multiline: field.isMultiline(), maxLength: field.getMaxLength() };
  }
  if (field instanceof PDFCheckBox) return { kind: "checkbox", checked: field.isChecked() };
  if (field instanceof PDFDropdown) return { kind: "select", value: field.getSelected()[0] ?? "", options: field.getOptions() };
  if (field instanceof PDFRadioGroup) return { kind: "select", value: field.getSelected() ?? "", options: field.getOptions() };
  return undefined;
}

function fieldsOf(form: PDFForm) {
  try {
    return form.getFields();
  } catch {
    return [];
  }
}

export async function readPdfFormFields(bytes: Uint8Array): Promise<PdfFormField[]> {
  const doc = await loadPdf(bytes);
  const acroForm = doc.catalog.getAcroForm();
  if (!acroForm) return [];
  const owners = widgetOwners(doc);
  const seen = new Set<string>();
  const result: PdfFormField[] = [];
  for (const field of fieldsOf(PDFForm.of(acroForm, doc))) {
    try {
      const fieldName = field.getName();
      const value = fieldName && !seen.has(fieldName) ? valueOf(field) : undefined;
      if (!value) continue;
      seen.add(fieldName);
      const tip = tooltipOf(field);
      result.push({ ...value, name: fieldName, label: tip || tidyName(fieldName), labelled: tip !== "", place: placeOf(field, owners) });
    } catch {
      continue;
    }
  }
  return result;
}

function picked(value: string | boolean) {
  return typeof value === "string" ? value : "";
}

function fill(field: PDFField, value: string | boolean, charset: ReadonlySet<number>) {
  if (field instanceof PDFTextField) {
    const limit = field.getMaxLength();
    const text = printableText(String(value), charset).slice(0, limit);
    if ((field.getText() ?? "") === text) return false;
    field.setText(text);
    return true;
  }
  if (field instanceof PDFCheckBox) {
    if (field.isChecked() === Boolean(value)) return false;
    if (value) field.check();
    else field.uncheck();
    return true;
  }
  if (field instanceof PDFDropdown || field instanceof PDFRadioGroup) {
    const choice = picked(value);
    const current = field instanceof PDFDropdown ? (field.getSelected()[0] ?? "") : (field.getSelected() ?? "");
    if (current === choice) return false;
    if (choice && field.getOptions().includes(choice)) field.select(choice);
    else field.clear();
    return true;
  }
  return false;
}

function paint(field: PDFField, font: PDFFont) {
  if (field instanceof PDFTextField || field instanceof PDFDropdown || field instanceof PDFOptionList) field.updateAppearances(font);
  else if (field instanceof PDFCheckBox || field instanceof PDFRadioGroup) field.updateAppearances();
}

function numbers(doc: PDFDocument, value: PDFObject | undefined) {
  const found = value instanceof PDFRef ? doc.context.lookup(value) : value;
  if (!(found instanceof PDFArray)) return undefined;
  const list = Array.from({ length: found.size() }, (_, index) => found.lookup(index)).flatMap((item) =>
    item instanceof PDFNumber ? [item.asNumber()] : [],
  );
  return list.length === found.size() ? list : undefined;
}

function appearanceOf(doc: PDFDocument, widget: PDFWidgetAnnotation) {
  const looks = widget.dict.lookup(name("AP"));
  const normal = looks instanceof PDFDict ? looks.get(name("N")) : undefined;
  const found = normal instanceof PDFRef ? doc.context.lookup(normal) : normal;
  if (found instanceof PDFStream) return normal instanceof PDFRef ? normal : undefined;
  if (!(found instanceof PDFDict)) return undefined;
  const state = widget.getAppearanceState();
  const chosen = state ? found.get(state) : undefined;
  return chosen instanceof PDFRef && doc.context.lookup(chosen) instanceof PDFStream ? chosen : undefined;
}

function spanOf(bbox: number[], matrix: number[]): Box {
  const [a, b, c, d, e, f] = matrix;
  const corners = [
    [bbox[0], bbox[1]],
    [bbox[2], bbox[1]],
    [bbox[0], bbox[3]],
    [bbox[2], bbox[3]],
  ].map(([x, y]) => ({ x: a * x + c * y + e, y: b * x + d * y + f }));
  return union(corners.map((point) => ({ x: point.x, y: point.y, width: 0, height: 0 })));
}

function stamp(doc: PDFDocument, page: PDFPage, widget: PDFWidgetAnnotation, look: PDFRef, shared: PDFObject | undefined) {
  const stream = doc.context.lookup(look);
  if (!(stream instanceof PDFStream)) return;
  if (shared && !stream.dict.has(name("Resources"))) stream.dict.set(name("Resources"), shared);
  const bbox = numbers(doc, stream.dict.get(name("BBox")));
  const matrix = numbers(doc, stream.dict.get(name("Matrix")));
  if (!bbox || bbox.length !== 4) return;
  const span = spanOf(bbox, matrix?.length === 6 ? matrix : [1, 0, 0, 1, 0, 0]);
  const rect = rectOf(widget);
  if (span.width <= 0 || span.height <= 0 || rect.width <= 0 || rect.height <= 0) return;
  const scaleX = rect.width / span.width;
  const scaleY = rect.height / span.height;
  const key = page.node.newXObject("FlatWidget", look);
  page.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(scaleX, 0, 0, scaleY, rect.x - span.x * scaleX, rect.y - span.y * scaleY),
    drawObject(key),
    popGraphicsState(),
  );
}

function flattenFields(doc: PDFDocument, form: PDFForm, fields: PDFField[]) {
  const owners = widgetOwners(doc);
  const removed = new Set<PDFRef>();
  const shared = form.acroForm.dict.get(name("DR"));
  for (const field of fields) {
    for (const widget of field.acroField.getWidgets()) {
      const owner = owners.get(widget.dict);
      if (!owner) continue;
      const look = appearanceOf(doc, widget);
      if (look && (widget.getFlags() & hiddenFlags) === 0) stamp(doc, owner.page, widget, look, shared);
      owner.page.node.removeAnnot(owner.ref);
      removed.add(owner.ref);
    }
  }
  doc.catalog.delete(name("AcroForm"));
  forgetAnnotations(doc, removed);
}

export function fillForm(doc: PDFDocument, values: FormFieldValues, flatten: boolean, font: PDFFont) {
  if (!doc.catalog.getAcroForm() || (!flatten && Object.keys(values).length === 0)) return;
  const form = doc.getForm();
  const fields = fieldsOf(form);
  const changed = new Set<PDFField>();
  const charset = charsetOf(font);
  for (const field of fields) {
    try {
      const fieldName = field.getName();
      if (Object.hasOwn(values, fieldName) && fill(field, values[fieldName], charset)) changed.add(field);
    } catch {
      continue;
    }
  }
  let stale = false;
  for (const field of fields) {
    try {
      if ((flatten || changed.has(field)) && field.needsAppearancesUpdate()) paint(field, font);
    } catch {
      stale = true;
    }
  }
  if (flatten) flattenFields(doc, form, fields);
  else if (stale) form.acroForm.dict.set(name("NeedAppearances"), PDFBool.True);
}
