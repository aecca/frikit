import {
  degrees,
  PDFArray,
  PDFDict,
  type PDFDocument,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFNumber,
  type PDFObject,
  PDFPage,
  PDFRef,
  PDFStream,
  PDFString,
} from "pdf-lib";
import type { Size } from "~/lib/geometry";
import { copyPagesWithLinks, rotationOf } from "~/lib/pdf-edit";

export type Placement = { kind: "base"; source: number; index: number } | { kind: "blank"; size: Size };

const name = (key: string) => PDFName.of(key);
const inherited = ["Resources", "MediaBox", "CropBox", "Rotate"].map(name);

function lookup(doc: PDFDocument, value: PDFObject | undefined) {
  return value instanceof PDFRef ? doc.context.lookup(value) : value;
}

function dictOf(doc: PDFDocument, value: PDFObject | undefined) {
  const found = lookup(doc, value);
  return found instanceof PDFDict ? found : undefined;
}

function arrayOf(doc: PDFDocument, value: PDFObject | undefined) {
  const found = lookup(doc, value);
  return found instanceof PDFArray ? found : undefined;
}

function textOf(value: PDFObject | undefined) {
  if (value instanceof PDFString || value instanceof PDFHexString) return value.decodeText();
  return value instanceof PDFName ? value.decodeText() : undefined;
}

function itemsOf(list: PDFArray) {
  return Array.from({ length: list.size() }, (_, index) => list.get(index));
}

function pin(page: PDFPage) {
  page.setRotation(degrees(rotationOf(page)));
  const media = page.node.get(name("MediaBox"));
  if (!page.node.get(name("CropBox")) && media) page.node.set(name("CropBox"), media);
}

function pinInherited(page: PDFPage) {
  for (const key of inherited) {
    if (page.node.get(key) !== undefined) continue;
    const value = page.node.getInheritableAttribute(key);
    if (value !== undefined) page.node.set(key, value);
  }
}

class Cleaner {
  private named?: Map<string, PDFObject>;

  constructor(
    private readonly doc: PDFDocument,
    private readonly pages: ReadonlySet<PDFRef>,
    private readonly annots: ReadonlySet<PDFRef>,
  ) {}

  private get catalog() {
    return this.doc.catalog;
  }

  private dests() {
    if (this.named) return this.named;
    const named = new Map<string, PDFObject>();
    const legacy = dictOf(this.doc, this.catalog.get(name("Dests")));
    for (const [key, value] of legacy?.entries() ?? []) named.set(key.decodeText(), value);
    this.walkNames(this.nameTree(), (key, value) => {
      named.set(key, value);
      return true;
    });
    this.named = named;
    return named;
  }

  private nameTree() {
    return dictOf(this.doc, dictOf(this.doc, this.catalog.get(name("Names")))?.get(name("Dests")));
  }

  private walkNames(node: PDFDict | undefined, visit: (key: string, value: PDFObject) => boolean, seen = new Set<PDFDict>()) {
    if (!node || seen.has(node)) return;
    seen.add(node);
    const names = arrayOf(this.doc, node.get(name("Names")));
    if (names) {
      const kept: PDFObject[] = [];
      for (let index = 0; index + 1 < names.size(); index += 2) {
        const key = textOf(lookup(this.doc, names.get(index)));
        const value = names.get(index + 1);
        if (key === undefined || visit(key, value)) kept.push(names.get(index), value);
      }
      if (kept.length < names.size()) node.set(name("Names"), this.doc.context.obj(kept));
    }
    const kids = arrayOf(this.doc, node.get(name("Kids")));
    for (const kid of kids ? itemsOf(kids) : []) this.walkNames(dictOf(this.doc, kid), visit, seen);
  }

  private gone(value: PDFObject | undefined) {
    return value instanceof PDFRef && (this.pages.has(value) || this.annots.has(value));
  }

  private dead(value: PDFObject | undefined, depth = 0): boolean {
    if (depth > 4) return false;
    const found = lookup(this.doc, value);
    if (found instanceof PDFArray) {
      const first = found.get(0);
      return first === PDFNull || this.gone(first);
    }
    if (found instanceof PDFDict) return this.dead(found.get(name("D")), depth + 1);
    const key = textOf(found);
    return key !== undefined && this.dead(this.dests().get(key), depth + 1);
  }

  private leadsNowhere(item: PDFDict) {
    const dest = item.get(name("Dest"));
    if (dest) return this.dead(dest);
    const action = dictOf(this.doc, item.get(name("A")));
    return action?.get(name("S")) === name("GoTo") && this.dead(action.get(name("D")));
  }

  private children(parent: PDFDict) {
    const list: PDFRef[] = [];
    let next = parent.get(name("First"));
    while (next instanceof PDFRef && !list.includes(next)) {
      list.push(next);
      next = dictOf(this.doc, next)?.get(name("Next"));
    }
    return list;
  }

  private relink(parent: PDFDict, kept: PDFRef[]) {
    if (kept.length === 0) {
      for (const key of ["First", "Last", "Count"]) parent.delete(name(key));
      return;
    }
    parent.set(name("First"), kept[0]);
    parent.set(name("Last"), kept[kept.length - 1]);
    kept.forEach((ref, index) => {
      const item = dictOf(this.doc, ref);
      if (!item) return;
      if (index > 0) item.set(name("Prev"), kept[index - 1]);
      else item.delete(name("Prev"));
      if (index < kept.length - 1) item.set(name("Next"), kept[index + 1]);
      else item.delete(name("Next"));
    });
  }

  private pruneOutline(parent: PDFDict, depth = 0): number {
    if (depth > 64) return 0;
    const kept: PDFRef[] = [];
    let shown = 0;
    for (const ref of this.children(parent)) {
      const item = dictOf(this.doc, ref);
      if (!item) continue;
      const below = this.pruneOutline(item, depth + 1);
      const branch = item.get(name("First")) !== undefined;
      if (this.leadsNowhere(item)) {
        if (!branch) continue;
        item.delete(name("Dest"));
        item.delete(name("A"));
      }
      const count = lookup(this.doc, item.get(name("Count")));
      const open = count instanceof PDFNumber && count.asNumber() > 0;
      if (branch) item.set(name("Count"), PDFNumber.of(open ? below : -below));
      kept.push(ref);
      shown += 1 + (open ? below : 0);
    }
    this.relink(parent, kept);
    return shown;
  }

  outline() {
    const root = dictOf(this.doc, this.catalog.get(name("Outlines")));
    if (!root) return;
    const shown = this.pruneOutline(root);
    if (root.get(name("First"))) root.set(name("Count"), PDFNumber.of(shown));
    else this.catalog.delete(name("Outlines"));
  }

  links(pages: readonly PDFPage[]) {
    for (const page of pages) {
      const annots = arrayOf(this.doc, page.node.get(name("Annots")));
      for (let index = (annots?.size() ?? 0) - 1; annots && index >= 0; index -= 1) {
        const annot = dictOf(this.doc, annots.get(index));
        if (annot?.get(name("Subtype")) === name("Link") && this.leadsNowhere(annot)) annots.remove(index);
      }
    }
  }

  destinations() {
    const legacy = dictOf(this.doc, this.catalog.get(name("Dests")));
    for (const [key, value] of legacy?.entries() ?? []) if (this.dead(value)) legacy?.delete(key);
    this.walkNames(this.nameTree(), (_key, value) => !this.dead(value));
    const open = this.catalog.get(name("OpenAction"));
    const action = dictOf(this.doc, open);
    if (action ? this.leadsNowhere(action) : this.dead(open)) this.catalog.delete(name("OpenAction"));
  }

  private keepField(ref: PDFObject, depth = 0): boolean {
    if (this.gone(ref)) return false;
    const kids = arrayOf(this.doc, dictOf(this.doc, ref)?.get(name("Kids")));
    if (!kids || depth > 32) return true;
    const before = kids.size();
    for (let index = kids.size() - 1; index >= 0; index -= 1) if (!this.keepField(kids.get(index), depth + 1)) kids.remove(index);
    return before === 0 || kids.size() > 0;
  }

  fields() {
    const form = dictOf(this.doc, this.catalog.get(name("AcroForm")));
    const fields = arrayOf(this.doc, form?.get(name("Fields")));
    if (!form || !fields) return;
    const before = fields.size();
    for (let index = fields.size() - 1; index >= 0; index -= 1) if (!this.keepField(fields.get(index))) fields.remove(index);
    if (fields.size() < before) form.delete(name("XFA"));
  }

  private keepKid(kid: PDFObject, page: PDFObject | undefined, seen: Set<PDFDict>): boolean {
    if (kid instanceof PDFNumber) return !this.gone(page);
    const node = dictOf(this.doc, kid);
    if (!node) return true;
    const at = node.get(name("Pg")) ?? page;
    const type = node.get(name("Type"));
    if (type === name("MCR")) return !this.gone(at);
    if (type === name("OBJR")) return !this.gone(at) && !this.gone(node.get(name("Obj")));
    return this.pruneElement(node, page, seen);
  }

  private pruneElement(node: PDFDict, page: PDFObject | undefined, seen: Set<PDFDict>): boolean {
    if (seen.has(node)) return true;
    seen.add(node);
    const own = node.get(name("Pg"));
    const at = own ?? page;
    if (this.gone(own)) node.delete(name("Pg"));
    const value = node.get(name("K"));
    if (value === undefined) return true;
    const list = arrayOf(this.doc, value);
    const kids = list ? itemsOf(list) : [value];
    const kept = kids.filter((kid) => this.keepKid(kid, at, seen));
    if (kept.length === kids.length) return true;
    if (kept.length === 0) {
      node.delete(name("K"));
      return false;
    }
    node.set(name("K"), this.doc.context.obj(kept));
    return true;
  }

  private pruneNumbers(node: PDFDict | undefined, keys: ReadonlySet<number>, seen = new Set<PDFDict>()) {
    if (!node || seen.has(node)) return;
    seen.add(node);
    const nums = arrayOf(this.doc, node.get(name("Nums")));
    if (nums) {
      const kept: PDFObject[] = [];
      for (let index = 0; index + 1 < nums.size(); index += 2) {
        const key = lookup(this.doc, nums.get(index));
        if (!(key instanceof PDFNumber && keys.has(key.asNumber()))) kept.push(nums.get(index), nums.get(index + 1));
      }
      if (kept.length < nums.size()) node.set(name("Nums"), this.doc.context.obj(kept));
    }
    const kids = arrayOf(this.doc, node.get(name("Kids")));
    for (const kid of kids ? itemsOf(kids) : []) this.pruneNumbers(dictOf(this.doc, kid), keys, seen);
  }

  structure(pages: readonly PDFPage[]) {
    const root = dictOf(this.doc, this.catalog.get(name("StructTreeRoot")));
    if (!root) return;
    this.pruneElement(root, undefined, new Set());
    const keys = new Set<number>();
    const add = (value: PDFObject | undefined) => {
      const found = lookup(this.doc, value);
      if (found instanceof PDFNumber) keys.add(found.asNumber());
    };
    for (const page of pages) add(page.node.get(name("StructParents")));
    for (const ref of this.annots) add(dictOf(this.doc, ref)?.get(name("StructParent")));
    this.pruneNumbers(dictOf(this.doc, root.get(name("ParentTree"))), keys);
  }

  sweep() {
    const seen = new Set<PDFObject>();
    const pending: PDFObject[] = [this.doc.context.trailerInfo.Root].filter((root) => root !== undefined);
    for (let item = pending.pop(); item; item = pending.pop()) {
      const node = lookup(this.doc, item);
      if (!node || seen.has(node)) continue;
      seen.add(node);
      if (node instanceof PDFArray) {
        const destination = node.get(1) instanceof PDFName;
        for (let index = node.size() - 1; index >= 0; index -= 1) {
          const value = node.get(index);
          if (!this.gone(value)) pending.push(value);
          else if (destination && index === 0) node.set(index, PDFNull);
          else node.remove(index);
        }
        continue;
      }
      const dict = node instanceof PDFStream ? node.dict : node;
      if (!(dict instanceof PDFDict)) continue;
      for (const [key, value] of dict.entries()) {
        if (this.gone(value)) dict.delete(key);
        else pending.push(value);
      }
    }
  }
}

function annotationsOf(doc: PDFDocument, pages: readonly PDFPage[]) {
  const refs = new Set<PDFRef>();
  for (const page of pages) {
    const annots = arrayOf(doc, page.node.get(name("Annots")));
    for (const ref of annots ? itemsOf(annots) : []) if (ref instanceof PDFRef) refs.add(ref);
  }
  return refs;
}

function unlinkStructure(doc: PDFDocument, page: PDFPage) {
  page.node.delete(name("StructParents"));
  const annots = arrayOf(doc, page.node.get(name("Annots")));
  for (const annot of annots ? itemsOf(annots) : []) dictOf(doc, annot)?.delete(name("StructParent"));
}

async function copyExtras(doc: PDFDocument, extras: readonly PDFDocument[], placements: readonly Placement[]) {
  const copies = new Map<string, PDFPage>();
  for (const [offset, extra] of extras.entries()) {
    const source = offset + 1;
    const indices = [...new Set(placements.flatMap((place) => (place.kind === "base" && place.source === source ? [place.index] : [])))];
    if (indices.length === 0) continue;
    const pages = await copyPagesWithLinks(doc, extra, indices);
    pages.forEach((page, position) => {
      pin(page);
      unlinkStructure(doc, page);
      copies.set(`${source}:${indices[position]}`, page);
    });
  }
  new Cleaner(doc, new Set(), new Set()).links([...copies.values()]);
  return copies;
}

function blank(doc: PDFDocument, size: Size) {
  const page = PDFPage.create(doc);
  page.setSize(size.width, size.height);
  pin(page);
  return page;
}

export function forgetAnnotations(doc: PDFDocument, refs: ReadonlySet<PDFRef>) {
  if (refs.size === 0) return;
  const cleaner = new Cleaner(doc, new Set(), refs);
  cleaner.structure([]);
  cleaner.sweep();
}

function forgetPages(doc: PDFDocument, gone: readonly PDFPage[], kept: readonly PDFPage[]) {
  if (gone.length === 0) return;
  const cleaner = new Cleaner(doc, new Set(gone.map((page) => page.ref)), annotationsOf(doc, gone));
  cleaner.outline();
  cleaner.links(kept);
  cleaner.destinations();
  cleaner.fields();
  cleaner.structure(gone);
  cleaner.sweep();
}

export async function arrangePages(doc: PDFDocument, extras: readonly PDFDocument[], placements: readonly Placement[]) {
  const base = doc.getPages();
  const copies = await copyExtras(doc, extras, placements);
  const target = placements.map((place) => {
    if (place.kind === "blank") return blank(doc, place.size);
    const page = place.source === 0 ? base[place.index] : copies.get(`${place.source}:${place.index}`);
    if (!page) throw new Error("Missing page");
    return page;
  });
  const used = new Set(target);
  for (let index = base.length - 1; index >= 0; index -= 1) if (!used.has(base[index])) doc.removePage(index);
  const remaining = base.filter((page) => used.has(page));
  const order = target.filter((page) => remaining.includes(page));
  if (order.some((page, index) => page !== remaining[index])) {
    for (const page of remaining) pinInherited(page);
    for (let index = remaining.length - 1; index >= 0; index -= 1) doc.removePage(index);
    target.forEach((page, index) => doc.insertPage(index, page));
  } else {
    target.forEach((page, index) => {
      if (!remaining.includes(page)) doc.insertPage(index, page);
    });
  }
  forgetPages(
    doc,
    base.filter((page) => !used.has(page)),
    target,
  );
  return target;
}

export function dropUnreachable(doc: PDFDocument) {
  const { context } = doc;
  const reached = new Set<PDFRef>();
  const seen = new Set<PDFObject>();
  const { Root, Info, Encrypt, ID } = context.trailerInfo;
  const pending = [Root, Info, Encrypt, ID].filter((value) => value !== undefined);
  for (let item = pending.pop(); item; item = pending.pop()) {
    if (item instanceof PDFRef) {
      if (reached.has(item)) continue;
      reached.add(item);
      const target = context.lookup(item);
      if (target) pending.push(target);
      continue;
    }
    if (seen.has(item)) continue;
    seen.add(item);
    if (item instanceof PDFArray) for (const value of itemsOf(item)) pending.push(value);
    else if (item instanceof PDFStream) pending.push(item.dict);
    else if (item instanceof PDFDict) for (const [, value] of item.entries()) pending.push(value);
  }
  for (const [ref] of context.enumerateIndirectObjects()) if (!reached.has(ref)) context.delete(ref);
}
