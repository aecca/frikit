export type Border = { width: number; color: string; style: "solid" | "dashed" | "dotted" | "double"; space: number };

export type Borders = { top?: Border; right?: Border; bottom?: Border; left?: Border };

export type Font = { name: string; size: number; bold: boolean; italic: boolean };

export type TextRun = {
  kind: "text";
  text: string;
  font: Font;
  underline: boolean;
  strike: boolean;
  color?: string;
  highlight?: string;
  script?: "super" | "sub";
  spacing?: number;
  field?: "page" | "pages";
};

export type ImageRun = {
  kind: "image";
  data: Uint8Array;
  type: "png" | "jpeg" | "gif" | "bmp" | "tiff";
  width: number;
  height: number;
  crop?: [number, number, number, number];
};

export type Across = { from: "page" | "margin" | "leftMargin" | "rightMargin" | "character"; offset: number; align?: "left" | "center" | "right" };

export type Down = { from: "page" | "margin" | "topMargin" | "bottomMargin" | "paragraph"; offset: number; align?: "top" | "center" | "bottom" };

export type Anchor = { image: ImageRun; x: Across; y: Down; behind: boolean };

export type Figure = { kind: "figure"; image: ImageRun; x: Across; before: number; after: number };

export type Frame = { x: Across; y: Down; width?: number };

export type Run = TextRun | ImageRun | { kind: "break" } | { kind: "tab"; font: Font; underline: boolean };

export type TabStop = { at: number; align: "left" | "center" | "right" | "decimal"; leader: string };

export type LineSpacing = { rule: "auto"; value: number } | { rule: "exact" | "atLeast"; value: number };

export type Marker = { text: string; font: Font; color?: string; gap: "tab" | "space" | "none"; align: "left" | "center" | "right" };

export type Paragraph = {
  kind: "paragraph";
  runs: Run[];
  font: Font;
  align: "left" | "center" | "right" | "justify";
  left: number;
  right: number;
  firstLine: number;
  before: number;
  after: number;
  line: LineSpacing;
  tabs: TabStop[];
  shade?: string;
  borders: Borders;
  keepNext: boolean;
  marker?: Marker;
  anchors?: Anchor[];
  frame?: Frame;
};

export type Cell = {
  blocks: Block[];
  span: number;
  rowSpan: number;
  width: number;
  shade?: string;
  borders: Borders;
  valign: "top" | "middle" | "bottom";
  padding: [number, number, number, number];
};

export type Row = { cells: Cell[]; height?: number; whole?: boolean };

export type Table = { kind: "table"; columns: number[]; rows: Row[]; indent: number; align: "left" | "center" | "right" };

export type Block = Paragraph | Table | Figure | { kind: "pageBreak" };

export type Margins = { top: number; right: number; bottom: number; left: number; header: number; footer: number };

export type Section = {
  width: number;
  height: number;
  margins: Margins;
  blocks: Block[];
  header?: Block[];
  footer?: Block[];
  firstHeader?: Block[];
  firstFooter?: Block[];
  titlePage: boolean;
  newPage: boolean;
  pageStart?: number;
};

export type DocxDocument = { title: string; size: number; tab: number; sections: Section[] };
