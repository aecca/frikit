import { strToU8, zipSync } from "fflate";
import type { Block, Cell, Line, ListFormat, Paragraph, Picture, Run, Table, WordDocument } from "./model";

const ns = {
  w: "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  wp: "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
  a: "http://schemas.openxmlformats.org/drawingml/2006/main",
  pic: "http://schemas.openxmlformats.org/drawingml/2006/picture",
  rel: "http://schemas.openxmlformats.org/package/2006/relationships",
};

const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const twips = (points: number) => Math.round(points * 20);
const emu = (points: number) => Math.round(points * 12700);
const spacer = '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr></w:pPr></w:p>';
const bulletMarks = ["•", "◦", "▪"];

export function cleanText(value: string) {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
}

function escape(value: string) {
  return cleanText(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function hash(data: Uint8Array) {
  let value = 0x811c9dc5;
  for (let index = 0; index < data.length; index += 1) value = Math.imul(value ^ data[index], 0x01000193);
  return `${(value >>> 0).toString(16)}-${data.length}`;
}

function border(name: string, line: Line | undefined) {
  if (!line) return `<w:${name} w:val="nil"/>`;
  const size = Math.max(2, Math.min(96, Math.round(line.width * 8)));
  return `<w:${name} w:val="single" w:sz="${size}" w:space="0" w:color="${line.color}"/>`;
}

type Part = { name: string; xml: string };

class Writer {
  relationships: string[] = [];
  media = new Map<string, { id: string; file: string; data: Uint8Array }>();
  links = new Map<string, string>();
  formats = new Map<string, number>();
  lists = new Map<number, { numId: number; key: string; start: number; level: number; bullet: boolean }>();
  drawing = 0;
  nextRel = 10;

  constructor(readonly doc: WordDocument) {}

  rel(type: string, target: string, external = false) {
    const id = `rId${this.nextRel}`;
    this.nextRel += 1;
    this.relationships.push(
      `<Relationship Id="${id}" Type="${ns.r}/${type}" Target="${escape(target)}"${external ? ' TargetMode="External"' : ""}/>`,
    );
    return id;
  }

  image(picture: Picture) {
    const key = hash(picture.data);
    let item = this.media.get(key);
    if (!item) {
      const file = `image${this.media.size + 1}.${picture.type === "jpeg" ? "jpeg" : "png"}`;
      item = { id: this.rel("image", `media/${file}`), file, data: picture.data };
      this.media.set(key, item);
    }
    return item.id;
  }

  link(uri: string) {
    let id = this.links.get(uri);
    if (!id) {
      id = this.rel("hyperlink", uri, true);
      this.links.set(uri, id);
    }
    return id;
  }

  numbering(item: NonNullable<Paragraph["list"]>) {
    let list = this.lists.get(item.id);
    if (!list) {
      const key = `${item.format}|${item.suffix}|${item.inline ? "space" : "tab"}|${item.format === "bullet" ? item.marker : ""}`;
      if (!this.formats.has(key)) this.formats.set(key, this.formats.size);
      list = { numId: this.lists.size + 1, key, start: item.start, level: item.level, bullet: item.format === "bullet" };
      this.lists.set(item.id, list);
    }
    return list.numId;
  }

  runProperties(run: Run) {
    let xml = "";
    if (run.font) {
      const font = escape(run.font);
      xml += `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>`;
    }
    if (run.bold) xml += "<w:b/><w:bCs/>";
    if (run.italic) xml += "<w:i/><w:iCs/>";
    if (run.strike) xml += "<w:strike/>";
    if (run.color) xml += `<w:color w:val="${run.color}"/>`;
    if (run.size) xml += `<w:sz w:val="${Math.max(2, Math.round(run.size * 2))}"/><w:szCs w:val="${Math.max(2, Math.round(run.size * 2))}"/>`;
    if (run.underline) xml += '<w:u w:val="single"/>';
    if (run.shade) xml += `<w:shd w:val="clear" w:color="auto" w:fill="${run.shade}"/>`;
    if (run.script) xml += `<w:vertAlign w:val="${run.script === "super" ? "superscript" : "subscript"}"/>`;
    return xml ? `<w:rPr>${xml}</w:rPr>` : "";
  }

  run(run: Run) {
    const properties = this.runProperties(run);
    if (run.field) {
      const instruction = run.field === "page" ? "PAGE" : "NUMPAGES";
      return `<w:fldSimple w:instr=" ${instruction} "><w:r>${properties}<w:t>${escape(run.text || "1")}</w:t></w:r></w:fldSimple>`;
    }
    const pieces = run.text.split(/(\t|\n)/);
    let body = "";
    for (const piece of pieces) {
      if (piece === "\t") body += "<w:tab/>";
      else if (piece === "\n") body += "<w:br/>";
      else if (piece) body += `<w:t xml:space="preserve">${escape(piece)}</w:t>`;
    }
    const xml = `<w:r>${properties}${body}</w:r>`;
    if (!run.link) return xml;
    return `<w:hyperlink r:id="${this.link(run.link)}" w:history="1">${xml}</w:hyperlink>`;
  }

  paragraph(paragraph: Paragraph) {
    let properties = "";
    if (paragraph.heading) properties += `<w:pStyle w:val="Heading${paragraph.heading}"/>`;
    if (paragraph.heading) properties += "<w:keepNext/>";
    if (paragraph.pageBreak && !paragraph.frame) properties += "<w:pageBreakBefore/>";
    if (paragraph.frame) {
      const { x, y, width } = paragraph.frame;
      properties += `<w:framePr w:w="${twips(width)}" w:wrap="around" w:hAnchor="page" w:vAnchor="page" w:x="${twips(x)}" w:y="${twips(y)}"/>`;
    }
    if (paragraph.list) properties += `<w:numPr><w:ilvl w:val="${paragraph.list.level}"/><w:numId w:val="${this.numbering(paragraph.list)}"/></w:numPr>`;
    if (paragraph.borderLeft || paragraph.borderBottom) {
      properties += "<w:pBdr>";
      if (paragraph.borderLeft) properties += border("left", paragraph.borderLeft).replace('w:space="0"', 'w:space="8"');
      if (paragraph.borderBottom) properties += border("bottom", paragraph.borderBottom).replace('w:space="0"', 'w:space="4"');
      properties += "</w:pBdr>";
    }
    if (paragraph.shade) properties += `<w:shd w:val="clear" w:color="auto" w:fill="${paragraph.shade}"/>`;
    if (paragraph.tabs?.length) {
      properties += `<w:tabs>${paragraph.tabs
        .map((tab) => `<w:tab w:val="${tab.align}" w:pos="${Math.max(0, twips(tab.at))}"/>`)
        .join("")}</w:tabs>`;
    }
    const line = paragraph.line && Math.abs(paragraph.line - 1) > 0.04 ? ` w:line="${Math.round(paragraph.line * 240)}" w:lineRule="auto"` : "";
    properties += `<w:spacing w:before="${twips(Math.max(0, paragraph.before ?? 0))}" w:after="0"${line}/>`;
    const indent = paragraph.indent ?? 0;
    const first = paragraph.firstLine ?? 0;
    const right = Math.max(0, twips(paragraph.right ?? 0));
    if (indent || first || right || paragraph.list) {
      const left = Math.max(0, twips(indent));
      const extra = first < 0 ? ` w:hanging="${Math.min(left, twips(-first))}"` : first > 0 ? ` w:firstLine="${twips(first)}"` : "";
      properties += `<w:ind w:left="${left}"${right ? ` w:right="${right}"` : ""}${extra}/>`;
    }
    if (paragraph.align && paragraph.align !== "left") properties += `<w:jc w:val="${paragraph.align === "justify" ? "both" : paragraph.align}"/>`;
    const lead = paragraph.runs.find((run) => run.text.trim());
    if (lead) properties += this.runProperties({ ...lead, link: undefined, shade: undefined, underline: undefined, strike: undefined, script: undefined, text: "" });
    const xml = `<w:p>${properties ? `<w:pPr>${properties}</w:pPr>` : ""}${paragraph.runs.map((run) => this.run(run)).join("")}</w:p>`;
    return paragraph.frame && paragraph.pageBreak ? spacer.replace("<w:pPr>", "<w:pPr><w:pageBreakBefore/>") + xml : xml;
  }

  graphic(picture: Picture, id: number) {
    const rel = this.image(picture);
    const cx = emu(picture.width);
    const cy = emu(picture.height);
    return `<a:graphic xmlns:a="${ns.a}"><a:graphicData uri="${ns.pic}"><pic:pic xmlns:pic="${ns.pic}"><pic:nvPicPr><pic:cNvPr id="${id}" name="Imagen ${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rel}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
  }

  picture(picture: Picture) {
    this.drawing += 1;
    const id = this.drawing;
    const cx = emu(picture.width);
    const cy = emu(picture.height);
    let drawing: string;
    if (picture.anchor) {
      drawing = `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${id}" behindDoc="${picture.anchor.behind ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${emu(picture.anchor.x)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${emu(picture.anchor.y)}</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="Imagen ${id}"/><wp:cNvGraphicFramePr/>${this.graphic(picture, id)}</wp:anchor>`;
    } else {
      drawing = `<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${id}" name="Imagen ${id}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${ns.a}" noChangeAspect="1"/></wp:cNvGraphicFramePr>${this.graphic(picture, id)}</wp:inline>`;
    }
    let properties = "";
    if (picture.pageBreak) properties += "<w:pageBreakBefore/>";
    if (picture.anchor) {
      properties += '<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr>';
      return `<w:p><w:pPr>${properties}</w:pPr><w:r><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr><w:drawing>${drawing}</w:drawing></w:r></w:p>`;
    }
    properties += `<w:spacing w:before="${twips(Math.max(0, picture.before ?? 0))}" w:after="0" w:line="240" w:lineRule="auto"/>`;
    if (picture.indent) properties += `<w:ind w:left="${Math.max(0, twips(picture.indent))}"/>`;
    if (picture.align && picture.align !== "left") properties += `<w:jc w:val="${picture.align}"/>`;
    return `<w:p><w:pPr>${properties}</w:pPr><w:r><w:drawing>${drawing}</w:drawing></w:r></w:p>`;
  }

  cell(cell: Cell, width: number) {
    let properties = `<w:tcW w:w="${twips(width)}" w:type="dxa"/>`;
    if (cell.span > 1) properties += `<w:gridSpan w:val="${cell.span}"/>`;
    if (cell.merge) properties += cell.merge === "restart" ? '<w:vMerge w:val="restart"/>' : "<w:vMerge/>";
    properties += `<w:tcBorders>${border("top", cell.top)}${border("left", cell.left)}${border("bottom", cell.bottom)}${border("right", cell.right)}</w:tcBorders>`;
    if (cell.fill) properties += `<w:shd w:val="clear" w:color="auto" w:fill="${cell.fill}"/>`;
    if (cell.valign && cell.valign !== "top") properties += `<w:vAlign w:val="${cell.valign}"/>`;
    let content = this.blocks(cell.merge === "continue" ? [] : cell.blocks);
    if (!content.endsWith("</w:p>")) content += spacer;
    return `<w:tc><w:tcPr>${properties}</w:tcPr>${content}</w:tc>`;
  }

  table(table: Table) {
    const total = table.columns.reduce((sum, width) => sum + width, 0);
    let xml = `<w:tbl><w:tblPr><w:tblW w:w="${twips(total)}" w:type="dxa"/>`;
    if (table.indent) xml += `<w:tblInd w:w="${twips(table.indent)}" w:type="dxa"/>`;
    xml += `<w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map((side) => border(side, undefined)).join("")}</w:tblBorders>`;
    const padding = twips(table.padding ?? 2);
    xml += `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="${padding}" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="${padding}" w:type="dxa"/></w:tblCellMar>`;
    xml += '<w:tblLook w:val="0000" w:firstRow="0" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr>';
    xml += `<w:tblGrid>${table.columns.map((width) => `<w:gridCol w:w="${twips(width)}"/>`).join("")}</w:tblGrid>`;
    for (const row of table.rows) {
      xml += "<w:tr>";
      if (row.height) xml += `<w:trPr><w:trHeight w:val="${twips(row.height)}" w:hRule="atLeast"/></w:trPr>`;
      let column = 0;
      for (const cell of row.cells) {
        const width = table.columns.slice(column, column + cell.span).reduce((sum, value) => sum + value, 0);
        xml += this.cell(cell, width);
        column += cell.span;
      }
      xml += "</w:tr>";
    }
    xml += "</w:tbl>";
    if (table.pageBreak) {
      xml = `<w:p><w:pPr><w:pageBreakBefore/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>${xml}`;
    } else if (table.before) {
      xml = `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${Math.max(20, twips(table.before))}" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>${xml}`;
    }
    return xml;
  }

  blocks(blocks: Block[]) {
    let xml = "";
    blocks.forEach((block, index) => {
      if (block.kind === "paragraph") xml += this.paragraph(block);
      else if (block.kind === "picture") xml += this.picture(block);
      else xml += this.table(block);
      const next = blocks[index + 1];
      const anchored = next?.kind === "paragraph" && (next.frame || !next.pageBreak);
      if (block.kind === "paragraph" && block.frame && !anchored) xml += spacer;
    });
    return xml;
  }

  part(root: "hdr" | "ftr", blocks: Block[]) {
    let body = blocks.length ? this.blocks(blocks) : spacer;
    if (!body.endsWith("</w:p>")) body += spacer;
    return `${head}<w:${root} xmlns:w="${ns.w}" xmlns:r="${ns.r}" xmlns:wp="${ns.wp}">${body}</w:${root}>`;
  }

  numberingXml() {
    const abstracts = [...this.formats.entries()]
      .map(([key, id]) => {
        const [format, suffix, gap, mark] = key.split("|") as [ListFormat, string, string, string];
        const levels = Array.from({ length: 9 }, (_, level) => {
          const indent = gap === "space" ? 0 : 360 * (level + 1) + 360;
          const hanging = gap === "space" ? 0 : 360;
          const text = format === "bullet" ? (level === 0 && mark ? mark : bulletMarks[level % bulletMarks.length]) : `%${level + 1}${suffix}`;
          return `<w:lvl w:ilvl="${level}"><w:start w:val="1"/><w:numFmt w:val="${format}"/><w:suff w:val="${gap}"/><w:lvlText w:val="${escape(text)}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${indent}" w:hanging="${hanging}"/></w:pPr></w:lvl>`;
        }).join("");
        return `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="hybridMultilevel"/>${levels}</w:abstractNum>`;
      })
      .join("");
    const nums = [...this.lists.values()]
      .map((list) => {
        const abstract = this.formats.get(list.key) ?? 0;
        const override = list.bullet ? "" : `<w:lvlOverride w:ilvl="${list.level}"><w:startOverride w:val="${list.start}"/></w:lvlOverride>`;
        return `<w:num w:numId="${list.numId}"><w:abstractNumId w:val="${abstract}"/>${override}</w:num>`;
      })
      .join("");
    return `${head}<w:numbering xmlns:w="${ns.w}">${abstracts}${nums}</w:numbering>`;
  }

  stylesXml() {
    const font = escape(this.doc.font);
    const size = Math.round(this.doc.size * 2);
    const heading = (level: number, scale: number) =>
      `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:outlineLvl w:val="${level - 1}"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="${Math.round(size * scale)}"/><w:szCs w:val="${Math.round(size * scale)}"/></w:rPr></w:style>`;
    return `${head}<w:styles xmlns:w="${ns.w}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>${heading(1, 1.6)}${heading(2, 1.35)}${heading(3, 1.15)}<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style><w:style w:type="numbering" w:default="1" w:styleId="NoList"><w:name w:val="No List"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/></w:style></w:styles>`;
  }

  documentXml() {
    const { doc } = this;
    let body = "";
    let previous: { width: number; height: number } | undefined;
    const sections: string[] = [];
    const references = [
      doc.header.length ? `<w:headerReference w:type="default" r:id="${this.rel("header", "header1.xml")}"/>` : "",
      doc.footer.length ? `<w:footerReference w:type="default" r:id="${this.rel("footer", "footer1.xml")}"/>` : "",
      doc.first ? `<w:headerReference w:type="first" r:id="${this.rel("header", "header2.xml")}"/>` : "",
      doc.first ? `<w:footerReference w:type="first" r:id="${this.rel("footer", "footer2.xml")}"/>` : "",
    ].join("");
    const section = (page: { width: number; height: number }) => {
      const landscape = page.width > page.height;
      const m = doc.margins;
      return `<w:sectPr>${references}<w:pgSz w:w="${twips(page.width)}" w:h="${twips(page.height)}"${landscape ? ' w:orient="landscape"' : ""}/><w:pgMar w:top="${twips(m.top)}" w:right="${twips(m.right)}" w:bottom="${twips(m.bottom)}" w:left="${twips(m.left)}" w:header="${twips(m.header)}" w:footer="${twips(m.footer)}" w:gutter="0"/>${doc.pageStart !== undefined ? `<w:pgNumType w:start="${doc.pageStart}"/>` : ""}<w:cols w:space="708"/>${doc.first ? "<w:titlePg/>" : ""}</w:sectPr>`;
    };
    doc.pages.forEach((page, index) => {
      const blocks: Block[] = page.blocks.length ? [...page.blocks] : [{ kind: "paragraph", runs: [] }];
      const resized = previous && (Math.abs(previous.width - page.width) > 2 || Math.abs(previous.height - page.height) > 2);
      if (resized && previous) {
        sections.push(section(previous));
        body += `<w:p><w:pPr>${section(previous)}</w:pPr></w:p>`;
      } else if (index > 0) {
        const first = blocks[0];
        blocks[0] = { ...first, pageBreak: true };
      }
      body += this.blocks(blocks);
      previous = page;
    });
    if (!body.endsWith("</w:p>")) body += spacer;
    body += section(previous ?? { width: 595.3, height: 841.9 });
    return `${head}<w:document xmlns:w="${ns.w}" xmlns:r="${ns.r}" xmlns:wp="${ns.wp}" xmlns:a="${ns.a}" xmlns:pic="${ns.pic}"><w:body>${body}</w:body></w:document>`;
  }
}

function coreXml(title: string) {
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  return `${head}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escape(title)}</dc:title><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
}

export function writeDocx(doc: WordDocument): Uint8Array {
  const writer = new Writer(doc);
  const document = writer.documentXml();
  const parts: Part[] = [];
  if (doc.header.length) parts.push({ name: "word/header1.xml", xml: writer.part("hdr", doc.header) });
  if (doc.footer.length) parts.push({ name: "word/footer1.xml", xml: writer.part("ftr", doc.footer) });
  if (doc.first) parts.push({ name: "word/header2.xml", xml: writer.part("hdr", doc.first.header) }, { name: "word/footer2.xml", xml: writer.part("ftr", doc.first.footer) });
  const hasNumbering = writer.lists.size > 0;
  const fixed = [
    `<Relationship Id="rId1" Type="${ns.r}/styles" Target="styles.xml"/>`,
    `<Relationship Id="rId2" Type="${ns.r}/settings" Target="settings.xml"/>`,
    hasNumbering ? `<Relationship Id="rId3" Type="${ns.r}/numbering" Target="numbering.xml"/>` : "",
  ];
  const overrides = [
    ["/word/document.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"],
    ["/word/styles.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"],
    ["/word/settings.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"],
    ["/docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml"],
    ["/docProps/app.xml", "application/vnd.openxmlformats-officedocument.extended-properties+xml"],
    ...(hasNumbering ? [["/word/numbering.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"]] : []),
    ...(doc.header.length ? [["/word/header1.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"]] : []),
    ...(doc.footer.length ? [["/word/footer1.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"]] : []),
    ...(doc.first
      ? [
          ["/word/header2.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"],
          ["/word/footer2.xml", "application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"],
        ]
      : []),
  ];
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>${overrides
        .map(([name, type]) => `<Override PartName="${name}" ContentType="${type}"/>`)
        .join("")}</Types>`,
    ),
    "_rels/.rels": strToU8(
      `${head}<Relationships xmlns="${ns.rel}"><Relationship Id="rId1" Type="${ns.r}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${ns.r}/extended-properties" Target="docProps/app.xml"/></Relationships>`,
    ),
    "docProps/core.xml": strToU8(coreXml(doc.title)),
    "docProps/app.xml": strToU8(
      `${head}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>frikit</Application></Properties>`,
    ),
    "word/document.xml": strToU8(document),
    "word/styles.xml": strToU8(writer.stylesXml()),
    "word/settings.xml": strToU8(
      `${head}<w:settings xmlns:w="${ns.w}"><w:defaultTabStop w:val="708"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`,
    ),
    "word/_rels/document.xml.rels": strToU8(
      `${head}<Relationships xmlns="${ns.rel}">${fixed.join("")}${writer.relationships.join("")}</Relationships>`,
    ),
  };
  if (hasNumbering) files["word/numbering.xml"] = strToU8(writer.numberingXml());
  for (const part of parts) files[part.name] = strToU8(part.xml);
  for (const item of writer.media.values()) files[`word/media/${item.file}`] = item.data;
  return zipSync(files, { level: 6 });
}
