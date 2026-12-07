export type Run = {
  text: string;
  font?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  shade?: string;
  link?: string;
  script?: "super" | "sub";
  field?: "page" | "pages";
};

export type ListFormat = "bullet" | "decimal" | "lowerLetter" | "upperLetter" | "lowerRoman" | "upperRoman";

export type ListItem = { id: number; level: number; format: ListFormat; start: number; suffix: "." | ")"; marker: string; inline?: boolean };

export type Line = { color: string; width: number };

export type Tab = { at: number; align: "left" | "right" };

export type Paragraph = {
  kind: "paragraph";
  runs: Run[];
  heading?: 1 | 2 | 3;
  align?: "left" | "center" | "right" | "justify";
  indent?: number;
  right?: number;
  firstLine?: number;
  before?: number;
  line?: number;
  list?: ListItem;
  tabs?: Tab[];
  shade?: string;
  borderLeft?: Line;
  borderBottom?: Line;
  pageBreak?: boolean;
  frame?: { x: number; y: number; width: number };
};

export type Picture = {
  kind: "picture";
  data: Uint8Array;
  type: "png" | "jpeg";
  width: number;
  height: number;
  align?: "left" | "center" | "right";
  indent?: number;
  before?: number;
  anchor?: { x: number; y: number; behind: boolean };
  pageBreak?: boolean;
};

export type Cell = {
  blocks: Block[];
  span: number;
  merge?: "restart" | "continue";
  fill?: string;
  top?: Line;
  bottom?: Line;
  left?: Line;
  right?: Line;
  valign?: "top" | "center" | "bottom";
};

export type Row = { cells: Cell[]; height?: number };

export type Table = { kind: "table"; columns: number[]; rows: Row[]; indent?: number; padding?: number; before?: number; pageBreak?: boolean };

export type Block = Paragraph | Table | Picture;

export type WordPage = { width: number; height: number; blocks: Block[] };

export type Margins = { top: number; right: number; bottom: number; left: number; header: number; footer: number };

export type WordDocument = {
  title: string;
  font: string;
  size: number;
  margins: Margins;
  pages: WordPage[];
  header: Block[];
  footer: Block[];
  first?: { header: Block[]; footer: Block[] };
  pageStart?: number;
};
