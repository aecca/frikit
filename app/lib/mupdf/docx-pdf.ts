import * as mupdf from "mupdf";
import { replaced } from "~/lib/docx/fonts";
import { acrossOf, type Anchored, blocksHtml, downOf, escape, type Face, type Frames, fontCss, type HtmlOptions, type Measure, type PageBox } from "~/lib/docx/html";
import type { Block, DocxDocument, ImageRun, Section } from "~/lib/docx/model";
import { readDocx } from "~/lib/docx/read";
import { EngineFault } from "./document";

type Float = { image: ImageRun; rect: [number, number, number, number]; behind: boolean };

type Boxed = { page: mupdf.Page; x: number; y: number };

type Layout = { document: mupdf.Document; pages: number; floats: Float[][]; boxes: Boxed[][] };

type Placed = { document: mupdf.Document; page: mupdf.Page; extent: number; shift: number; floats: Float[]; boxes: Boxed[] };

const fontNames: Record<Face["family"], string[]> = {
  sans: ["Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique"],
  serif: ["Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic"],
  mono: ["Courier", "Courier-Bold", "Courier-Oblique", "Courier-BoldOblique"],
  dingbats: ["ZapfDingbats", "ZapfDingbats", "ZapfDingbats", "ZapfDingbats"],
};

const encoder = new TextEncoder();

function open(html: string, width: number, height: number, em: number) {
  const document = mupdf.Document.openDocument(encoder.encode(html), "text/html");
  document.layout(width, height, em);
  return document;
}

function endOf(document: mupdf.Document) {
  const destination = document.resolveLinkDestination("#end");
  return { page: destination.page, y: destination.y };
}

function heightsOf(em: number) {
  const known = new Map<string, number[] | undefined>();
  return (html: string, count: number) => {
    if (known.has(html)) return known.get(html);
    const document = open(html, 20000, 50000, em);
    let ys: number[] | undefined = [];
    try {
      for (let at = 0; at < count && ys; at += 1) {
        const { page, y } = document.resolveLinkDestination(`#m${at}`);
        if (page > 0) ys = undefined;
        else ys.push(page < 0 ? 0 : y);
      }
    } catch {
      ys = undefined;
    } finally {
      document.destroy();
    }
    known.set(html, ys);
    return ys;
  };
}

function measurer(): { measure: Measure; close: () => void } {
  const fonts = new Map<string, mupdf.Font>();
  const laid = new Map<string, number>();
  const byLayout = (text: string, face: Face) => {
    const key = `${face.family}|${face.bold}|${face.italic}|${face.size}|${text}`;
    let width = laid.get(key);
    if (width === undefined) {
      const html = `<!DOCTYPE html><html><head><style>@page{margin:0}body{margin:0}p{margin:0;white-space:nowrap}</style></head><body><p style="${fontCss(face)}">${escape(text)}</p></body></html>`;
      const document = open(html, 20000, 1000, face.size);
      const page = document.loadPage(0);
      const text_ = page.toStructuredText("preserve-whitespace");
      width = 0;
      for (const block of JSON.parse(text_.asJSON()).blocks ?? []) for (const line of block.lines ?? []) width = Math.max(width, line.bbox.w);
      text_.destroy();
      page.destroy();
      document.destroy();
      laid.set(key, width);
    }
    return width;
  };
  const measure: Measure = (text, face) => {
    const name = fontNames[face.family][(face.bold ? 1 : 0) + (face.italic ? 2 : 0)];
    let font = fonts.get(name);
    if (!font) {
      font = new mupdf.Font(name);
      fonts.set(name, font);
    }
    let width = 0;
    for (const char of text) {
      const glyph = font.encodeCharacter(char.codePointAt(0) ?? 32);
      if (glyph === 0 && char.trim() !== "") return byLayout(text, face);
      width += font.advanceGlyph(glyph, 0);
    }
    return width * face.size;
  };
  return {
    measure,
    close: () => {
      for (const font of fonts.values()) font.destroy();
    },
  };
}

function frameOf(section: Section): PageBox {
  const { width, height, margins } = section;
  return { width, height, top: margins.top, right: margins.right, bottom: margins.bottom, left: margins.left };
}

function spotOf(document: mupdf.Document, id: string, room: number) {
  try {
    const { page, y } = document.resolveLinkDestination(`#${id}`);
    if (page < 0) return { page: 0, y: 0 };
    if (room - y < 0.5) return { page: page + 1, y: 0 };
    return { page, y };
  } catch {
    return undefined;
  }
}

function floatsOf(document: mupdf.Document, anchors: Anchored[], frame: PageBox, top: number, shift: number, room: number) {
  const pages: Float[][] = [];
  for (const { id, anchor, indent } of anchors) {
    const destination = spotOf(document, id, room);
    if (!destination) continue;
    const { image } = anchor;
    const x = acrossOf(anchor.x, image.width, frame, indent);
    const y = downOf(anchor.y, image.height, frame, top + destination.y + shift);
    (pages[destination.page] ??= []).push({ image, rect: [x, y, image.width, image.height], behind: anchor.behind });
  }
  return pages;
}

function extentOf(page: mupdf.Page) {
  const text = page.toStructuredText("preserve-whitespace");
  let start = Infinity;
  let end = -Infinity;
  for (const block of JSON.parse(text.asJSON()).blocks ?? []) {
    for (const line of block.lines ?? []) {
      start = Math.min(start, line.bbox.x);
      end = Math.max(end, line.bbox.x + line.bbox.w);
    }
  }
  text.destroy();
  return end > start ? { start, end } : undefined;
}

class Boxes {
  private readonly documents: mupdf.Document[] = [];
  private readonly pages: mupdf.Page[] = [];

  constructor(private readonly em: number) {}

  place(frames: Frames | undefined, body: mupdf.Document, frame: PageBox, top: number, shift: number, room: number) {
    const placed: Boxed[][] = [];
    if (!frames) return placed;
    const height = Math.max(frame.height * 3, 2000);
    const document = open(frames.html, frames.width, height, this.em);
    this.documents.push(document);
    const count = document.countPages();
    frames.list.forEach((framed, index) => {
      const destination = spotOf(body, framed.id, room);
      if (!destination || index >= count) return;
      const end = spotOf(document, `e${index}`, height);
      const tall = end && end.page === index ? end.y : height;
      const page = document.loadPage(index);
      this.pages.push(page);
      let width = framed.width;
      let start = 0;
      if (framed.frame.width === undefined) {
        const extent = extentOf(page);
        if (extent) {
          start = extent.start;
          width = extent.end - extent.start;
        }
      }
      const x = acrossOf(framed.frame.x, width, frame) - start;
      const y = downOf(framed.frame.y, tall, frame, top + destination.y + shift);
      (placed[destination.page] ??= []).push({ page, x, y });
    });
    return placed;
  }

  static draw(device: mupdf.Device, boxes: Boxed[] | undefined) {
    for (const { page, x, y } of boxes ?? []) page.run(device, mupdf.Matrix.translate(x, y));
  }

  close() {
    for (const page of this.pages) page.destroy();
    for (const document of this.documents) document.destroy();
    this.pages.length = 0;
    this.documents.length = 0;
  }
}

function pageOf(document: mupdf.Document, index: number, room: number) {
  return spotOf(document, `b${index}`, room)?.page ?? -1;
}

function keepBreaks(blocks: Block[], document: mupdf.Document, room: number) {
  const breaks = new Set<number>();
  let index = 0;
  while (index < blocks.length) {
    const block = blocks[index];
    if (block.kind !== "paragraph" || !block.keepNext) {
      index += 1;
      continue;
    }
    let next = index;
    while (next < blocks.length) {
      const current = blocks[next];
      if (current.kind !== "paragraph" || !current.keepNext) break;
      next += 1;
    }
    const follower = blocks[next];
    if (follower && follower.kind !== "pageBreak" && index > 0 && blocks[index - 1].kind !== "pageBreak") {
      const start = pageOf(document, index, room);
      const end = pageOf(document, next, room);
      const previous = pageOf(document, index - 1, room);
      if (start >= 0 && end > start && previous === start) breaks.add(index);
    }
    index = next + 1;
  }
  return breaks;
}

function layoutBody(section: Section, box: PageBox, options: HtmlOptions, em: number, boxes: Boxes): Layout {
  const room = box.height - box.top - box.bottom;
  let breaks = new Set<number>();
  for (let attempt = 0; ; attempt += 1) {
    const { html, anchors, frames } = blocksHtml(section.blocks, box, { ...options, breaks, ids: true });
    const document = open(html, box.width, box.height, em);
    const extra = attempt < 3 ? [...keepBreaks(section.blocks, document, room)].filter((index) => !breaks.has(index)) : [];
    if (extra.length === 0) {
      const frame = frameOf(section);
      return { document, pages: document.countPages(), floats: floatsOf(document, anchors, frame, box.top, 0, room), boxes: boxes.place(frames, document, frame, box.top, 0, room) };
    }
    document.destroy();
    breaks = new Set([...breaks, ...extra]);
  }
}

class Margins {
  private readonly cache = new Map<string, Placed>();

  constructor(
    private readonly options: HtmlOptions,
    private readonly em: number,
    private readonly boxes: Boxes,
  ) {}

  place(blocks: Block[] | undefined, section: Section, kind: "header" | "footer", page: number, pages: number) {
    if (!blocks || blocks.length === 0) return undefined;
    const { width, height, margins } = section;
    const top = kind === "header" ? margins.header : 0;
    const box: PageBox = { width, height, top, bottom: 0, left: margins.left, right: margins.right };
    const { html, anchors, frames } = blocksHtml(blocks, box, { ...this.options, page, pages });
    const key = `${width}x${height}|${html}`;
    let placed = this.cache.get(key);
    if (!placed) {
      const document = open(html, width, height, this.em);
      const end = endOf(document);
      const content = end.page === 0 ? end.y : height;
      const shift = kind === "footer" ? height - margins.footer - content : 0;
      const extent = kind === "header" ? top + content : margins.footer + content;
      const frame = frameOf(section);
      placed = {
        document,
        page: document.loadPage(0),
        extent,
        shift,
        floats: floatsOf(document, anchors, frame, top, shift, height - top)[0] ?? [],
        boxes: this.boxes.place(frames, document, frame, top, shift, height - top)[0] ?? [],
      };
      this.cache.set(key, placed);
    }
    return placed;
  }

  close() {
    for (const placed of this.cache.values()) {
      placed.page.destroy();
      placed.document.destroy();
    }
    this.cache.clear();
  }
}

class Pictures {
  private readonly images = new Map<Uint8Array, mupdf.Image | null>();

  draw(device: mupdf.Device, floats: Float[], behind: boolean) {
    for (const float of floats) {
      if (float.behind !== behind) continue;
      const image = this.image(float.image.data);
      const [x, y, width, height] = float.rect;
      if (image) device.fillImage(image, [width, 0, 0, height, x, y], 1);
    }
  }

  layer(device: mupdf.Device, placed: Placed | undefined) {
    if (!placed) return;
    this.draw(device, placed.floats, true);
    placed.page.run(device, mupdf.Matrix.translate(0, placed.shift));
    Boxes.draw(device, placed.boxes);
    this.draw(device, placed.floats, false);
  }

  close() {
    for (const image of this.images.values()) image?.destroy();
    this.images.clear();
  }

  private image(data: Uint8Array) {
    let image = this.images.get(data);
    if (image === undefined) {
      try {
        image = new mupdf.Image(data);
      } catch {
        image = null;
      }
      this.images.set(data, image);
    }
    return image;
  }
}

function cropped(run: ImageRun): ImageRun {
  if (!run.crop) return run;
  const plain: ImageRun = { kind: "image", data: run.data, type: run.type, width: run.width, height: run.height };
  const [left, top, right, bottom] = run.crop;
  let image: mupdf.Image | undefined;
  let pixmap: mupdf.Pixmap | undefined;
  let part: mupdf.Pixmap | undefined;
  try {
    image = new mupdf.Image(run.data);
    pixmap = image.toPixmap();
    const space = pixmap.getColorSpace();
    if (space && !space.isRGB() && !space.isGray()) {
      const converted = pixmap.convertToColorSpace(mupdf.ColorSpace.DeviceRGB, true);
      pixmap.destroy();
      pixmap = converted;
    }
    const width = pixmap.getWidth();
    const height = pixmap.getHeight();
    const x0 = Math.round(left * width);
    const y0 = Math.round(top * height);
    const x1 = Math.round(width * (1 - right));
    const y1 = Math.round(height * (1 - bottom));
    if (x1 - x0 < 1 || y1 - y0 < 1) return plain;
    part = pixmap.warp(
      [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ],
      x1 - x0,
      y1 - y0,
    );
    const photo = run.type === "jpeg" && !part.getAlpha();
    return { ...plain, data: photo ? part.asJPEG(92) : part.asPNG(), type: photo ? "jpeg" : "png" };
  } catch {
    return plain;
  } finally {
    part?.destroy();
    pixmap?.destroy();
    image?.destroy();
  }
}

function cropImages(word: DocxDocument) {
  const visit = (blocks: Block[] | undefined) => {
    for (const block of blocks ?? []) {
      if (block.kind === "table") for (const row of block.rows) for (const cell of row.cells) visit(cell.blocks);
      else if (block.kind === "figure") block.image = cropped(block.image);
      else if (block.kind === "paragraph") {
        block.runs = block.runs.map((run) => (run.kind === "image" ? cropped(run) : run));
        for (const anchor of block.anchors ?? []) anchor.image = cropped(anchor.image);
      }
    }
  };
  for (const section of word.sections) for (const blocks of [section.blocks, section.header, section.footer, section.firstHeader, section.firstFooter]) visit(blocks);
}

function fontsOf(word: DocxDocument) {
  const names = new Set<string>();
  const visit = (blocks: Block[] | undefined) => {
    for (const block of blocks ?? []) {
      if (block.kind === "table") for (const row of block.rows) for (const cell of row.cells) visit(cell.blocks);
      if (block.kind === "paragraph") for (const run of block.runs) if (run.kind === "text" && run.text.trim() !== "") names.add(run.font.name);
    }
  };
  for (const section of word.sections) for (const blocks of [section.blocks, section.header, section.footer, section.firstHeader, section.firstFooter]) visit(blocks);
  return [...names].filter(replaced);
}

function readWord(data: Uint8Array) {
  try {
    return readDocx(data);
  } catch {
    throw new EngineFault("broken");
  }
}

export function docxToPdf(data: Uint8Array) {
  const word = readWord(data);
  cropImages(word);
  const { measure, close } = measurer();
  const em = word.size;
  const options: HtmlOptions = { measure, tab: word.tab, heights: heightsOf(em) };
  const boxes = new Boxes(em);
  const margins = new Margins(options, em, boxes);
  const pictures = new Pictures();
  const layouts: Layout[] = [];
  const buffer = new mupdf.Buffer();
  try {
    for (const section of word.sections) {
      const header = margins.place(section.header, section, "header", 1, 1);
      const footer = margins.place(section.footer, section, "footer", 1, 1);
      const top = Math.max(section.margins.top, header ? header.extent : 0);
      const bottom = Math.max(section.margins.bottom, footer ? footer.extent : 0);
      const { width, height, margins: edges } = section;
      layouts.push(layoutBody(section, { width, height, top, bottom, left: edges.left, right: edges.right }, options, em, boxes));
    }
    const total = layouts.reduce((sum, layout) => sum + layout.pages, 0);
    const writer = new mupdf.DocumentWriter(buffer, "pdf", "compress");
    let number = 0;
    word.sections.forEach((section, at) => {
      const layout = layouts[at];
      if (section.pageStart !== undefined) number = section.pageStart - 1;
      for (let index = 0; index < layout.pages; index += 1) {
        number += 1;
        const first = index === 0 && section.titlePage;
        const device = writer.beginPage([0, 0, section.width, section.height]);
        pictures.layer(device, margins.place(first ? section.firstHeader : section.header, section, "header", number, total));
        pictures.layer(device, margins.place(first ? section.firstFooter : section.footer, section, "footer", number, total));
        const floats = layout.floats[index] ?? [];
        pictures.draw(device, floats, true);
        const page = layout.document.loadPage(index);
        page.run(device, mupdf.Matrix.identity);
        page.destroy();
        Boxes.draw(device, layout.boxes[index]);
        pictures.draw(device, floats, false);
        writer.endPage();
      }
    });
    writer.close();
    writer.destroy();
    return { data: buffer.asUint8Array().slice(), pages: total, fonts: fontsOf(word) };
  } finally {
    for (const layout of layouts) layout.document.destroy();
    margins.close();
    boxes.close();
    pictures.close();
    close();
    buffer.destroy();
  }
}
