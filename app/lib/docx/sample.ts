import { strToU8, zipSync } from "fflate";

const namespaces = [
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"',
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"',
  'xmlns:v="urn:schemas-microsoft-com:vml"',
  'xmlns:w10="urn:schemas-microsoft-com:office:word"',
].join(" ");

const relations = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

export type Sample = {
  body: string;
  styles?: string;
  numbering?: string;
  settings?: string;
  footnotes?: string;
  theme?: { major: string; minor: string };
  headers?: Record<string, string>;
  footers?: Record<string, string>;
  media?: Record<string, Uint8Array>;
};

function escapeText(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function r(text: string, props = "") {
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${escapeText(text)}</w:t></w:r>`;
}

export function p(content: string, props = "") {
  return `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ""}${content}</w:p>`;
}

export function field(instruction: string, shown: string, props = "") {
  const rPr = props ? `<w:rPr>${props}</w:rPr>` : "";
  const char = (type: string) => `<w:r>${rPr}<w:fldChar w:fldCharType="${type}"/></w:r>`;
  return `${char("begin")}<w:r>${rPr}<w:instrText xml:space="preserve"> ${instruction} </w:instrText></w:r>${char("separate")}${r(shown, props)}${char("end")}`;
}

export function cell(content: string, width: number, props = "") {
  return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${props}</w:tcPr>${content}</w:tc>`;
}

export function section(width: number, height: number, margin: number, extra = "") {
  const orient = width > height ? ' w:orient="landscape"' : "";
  return `<w:sectPr>${extra}<w:pgSz w:w="${width}" w:h="${height}"${orient}/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>`;
}

export function sampleDocx(sample: Sample) {
  const files: Record<string, Uint8Array> = {};
  const rels: string[] = [];
  const part = (name: string, root: string, type: string, content: string) => {
    files[`word/${name}`] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${root} ${namespaces}>${content}</w:${root}>`);
    rels.push(`<Relationship Id="${name.replace(/\.xml$/, "")}" Type="${relations}/${type}" Target="${name}"/>`);
  };
  if (sample.styles !== undefined) part("styles.xml", "styles", "styles", sample.styles);
  if (sample.numbering !== undefined) part("numbering.xml", "numbering", "numbering", sample.numbering);
  if (sample.settings !== undefined) part("settings.xml", "settings", "settings", sample.settings);
  if (sample.footnotes !== undefined) part("footnotes.xml", "footnotes", "footnotes", sample.footnotes);
  for (const [name, content] of Object.entries(sample.headers ?? {})) part(`${name}.xml`, "hdr", "header", content);
  for (const [name, content] of Object.entries(sample.footers ?? {})) part(`${name}.xml`, "ftr", "footer", content);
  if (sample.theme) {
    files["word/theme/theme1.xml"] = strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:fontScheme name="Office"><a:majorFont><a:latin typeface="${sample.theme.major}"/></a:majorFont><a:minorFont><a:latin typeface="${sample.theme.minor}"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`,
    );
    rels.push(`<Relationship Id="theme1" Type="${relations}/theme" Target="theme/theme1.xml"/>`);
  }
  for (const [name, data] of Object.entries(sample.media ?? {})) {
    files[`word/media/${name}`] = data;
    rels.push(`<Relationship Id="${name.replace(/\.\w+$/, "")}" Type="${relations}/image" Target="media/${name}"/>`);
  }
  files["word/document.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${namespaces}><w:body>${sample.body}</w:body></w:document>`);
  files["word/_rels/document.xml.rels"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join("")}</Relationships>`,
  );
  files["_rels/.rels"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${relations}/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  return zipSync(files);
}
