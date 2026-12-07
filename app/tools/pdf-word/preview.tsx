import { type CSSProperties, type ReactNode, useMemo } from "react";
import type { Block, Cell, Line, ListFormat, Paragraph, Picture, Run, Table, WordDocument } from "./model";

type Source = (picture: Picture) => string | undefined;

const bullets = ["•", "◦", "▪"];

function unit(points: number) {
  return `calc(var(--pt) * ${Math.round(points * 100) / 100})`;
}

function family(name: string | undefined, fallback: string) {
  const value = name || fallback;
  const generic = /mono|courier|consol|menlo|code/i.test(value) ? "monospace" : /times|georgia|garamond|cambria|serif|book|minion|palatino/i.test(value) ? "serif" : "sans-serif";
  return `"${value.replaceAll('"', "")}", ${generic}`;
}

function roman(value: number) {
  const table: [number, string][] = [
    [1000, "m"],
    [900, "cm"],
    [500, "d"],
    [400, "cd"],
    [100, "c"],
    [90, "xc"],
    [50, "l"],
    [40, "xl"],
    [10, "x"],
    [9, "ix"],
    [5, "v"],
    [4, "iv"],
    [1, "i"],
  ];
  let rest = value;
  let text = "";
  for (const [amount, letters] of table) {
    while (rest >= amount) {
      text += letters;
      rest -= amount;
    }
  }
  return text;
}

function markerText(format: ListFormat, level: number, value: number, suffix: string, mark: string) {
  if (format === "bullet") return level === 0 && mark ? mark : bullets[level % bullets.length];
  if (format === "decimal") return `${value}${suffix}`;
  if (format === "lowerLetter") return `${String.fromCharCode(96 + (((value - 1) % 26) + 1))}${suffix}`;
  if (format === "upperLetter") return `${String.fromCharCode(64 + (((value - 1) % 26) + 1))}${suffix}`;
  if (format === "lowerRoman") return `${roman(value)}${suffix}`;
  return `${roman(value).toUpperCase()}${suffix}`;
}

function border(line: Line | undefined) {
  return line ? `${unit(Math.max(0.5, line.width))} solid #${line.color}` : undefined;
}

type Markers = Map<Paragraph, string>;

function numberLists(groups: Block[][], markers: Markers) {
  const values = new Map<number, number>();
  const visit = (blocks: Block[]) => {
    for (const block of blocks) {
      if (block.kind === "table") for (const row of block.rows) for (const cell of row.cells) visit(cell.blocks);
      if (block.kind !== "paragraph" || !block.list) continue;
      const list = block.list;
      const value = (values.get(list.id) ?? list.start - 1) + 1;
      values.set(list.id, value);
      markers.set(block, markerText(list.format, list.level, value, list.suffix, list.marker));
    }
  };
  for (const blocks of groups) visit(blocks);
}

function listMarkers(doc: WordDocument) {
  const markers: Markers = new Map();
  numberLists(doc.pages.map((page) => page.blocks), markers);
  for (const blocks of [doc.header, doc.footer, doc.first?.header ?? [], doc.first?.footer ?? []]) numberLists([blocks], markers);
  return markers;
}

function RunView({ run, doc, page, pages }: { run: Run; doc: WordDocument; page: number; pages: number }) {
  const decorations = [run.underline && "underline", run.strike && "line-through"].filter(Boolean).join(" ");
  const style: CSSProperties = {
    fontFamily: run.font ? family(run.font, doc.font) : undefined,
    fontSize: run.size ? unit(run.script ? run.size * 0.7 : run.size) : run.script ? "0.7em" : undefined,
    fontWeight: run.bold ? 700 : run.bold === false ? 400 : undefined,
    fontStyle: run.italic ? "italic" : undefined,
    color: run.color ? `#${run.color}` : undefined,
    backgroundColor: run.shade ? `#${run.shade}` : undefined,
    textDecoration: decorations || undefined,
    verticalAlign: run.script === "super" ? "super" : run.script === "sub" ? "sub" : undefined,
  };
  const text = run.field === "page" ? String(page) : run.field === "pages" ? String(pages) : run.text;
  const pieces = text.split(/(\t|\n)/).map((piece, index) =>
    piece === "\t" ? (
      <span key={index} className="inline-block" style={{ width: unit(18) }} />
    ) : piece === "\n" ? (
      <br key={index} />
    ) : (
      piece
    ),
  );
  if (run.link) {
    return (
      <a href={run.link} target="_blank" rel="noreferrer noopener" style={style}>
        {pieces}
      </a>
    );
  }
  return <span style={style}>{pieces}</span>;
}

function segments(runs: Run[]) {
  const result: Run[][] = [[]];
  for (const run of runs) {
    run.text.split("\t").forEach((piece, index) => {
      if (index > 0) result.push([]);
      if (piece) result.at(-1)!.push({ ...run, text: piece });
    });
  }
  return result;
}

function ParagraphView({ paragraph, doc, markers, page, pages }: { paragraph: Paragraph; doc: WordDocument; markers: Markers; page: number; pages: number }) {
  const indent = paragraph.indent ?? 0;
  const first = paragraph.firstLine ?? 0;
  const lead = paragraph.runs.find((run) => run.text.trim());
  const line = (paragraph.line ?? 1) * 1.15;
  const style: CSSProperties = {
    marginTop: unit(Math.min(400, paragraph.before ?? 0)),
    paddingLeft: unit(Math.max(0, indent)),
    paddingRight: paragraph.right ? unit(paragraph.right) : undefined,
    textIndent: first ? unit(first) : undefined,
    textAlign: paragraph.align === "justify" ? "justify" : paragraph.align,
    lineHeight: line,
    backgroundColor: paragraph.shade ? `#${paragraph.shade}` : undefined,
    borderLeft: border(paragraph.borderLeft),
    borderBottom: border(paragraph.borderBottom),
    paddingBottom: paragraph.borderBottom ? unit(4) : undefined,
    minHeight: `${line}em`,
  };
  const marker = paragraph.list ? (markers.get(paragraph) ?? null) : null;
  const tabs = paragraph.tabs ?? [];
  const parts = tabs.length ? segments(paragraph.runs) : [paragraph.runs];
  const runs = (list: Run[]) => list.map((run, index) => <RunView key={index} run={run} doc={doc} page={page} pages={pages} />);
  return (
    <p style={style} className="relative m-0 break-words whitespace-pre-wrap">
      {marker && paragraph.list?.inline && <span style={{ color: lead?.color ? `#${lead.color}` : undefined }}>{`${marker} `}</span>}
      {marker && !paragraph.list?.inline && (
        <span
          className="inline-block"
          style={{ width: unit(-first || 14), textIndent: 0, fontSize: lead?.size && lead.size > doc.size ? unit(lead.size) : undefined, color: lead?.color ? `#${lead.color}` : undefined }}
        >
          {marker}
        </span>
      )}
      {runs(parts[0])}
      {parts.slice(1).map((part, index) => {
        const tab = tabs[Math.min(index, tabs.length - 1)];
        return (
          <span
            key={index}
            className="absolute top-0 whitespace-pre"
            style={{ left: unit(tab.at), textIndent: 0, transform: tab.align === "right" ? "translateX(-100%)" : undefined }}
          >
            {runs(part)}
          </span>
        );
      })}
    </p>
  );
}

function PictureView({ picture, source }: { picture: Picture; source: Source }) {
  const url = source(picture);
  const image = url ? <img src={url} alt="" className="max-w-full" style={{ width: unit(picture.width), height: unit(picture.height) }} /> : null;
  if (picture.anchor) {
    return (
      <div className="pointer-events-none absolute" style={{ left: unit(picture.anchor.x), top: unit(picture.anchor.y), zIndex: picture.anchor.behind ? 0 : 1 }}>
        {image}
      </div>
    );
  }
  return (
    <div
      style={{
        marginTop: unit(Math.min(400, picture.before ?? 0)),
        paddingLeft: unit(picture.indent ?? 0),
        textAlign: picture.align,
      }}
    >
      {image}
    </div>
  );
}

function spans(table: Table) {
  const result = table.rows.map((row) => row.cells.map(() => 1));
  table.rows.forEach((row, rowIndex) => {
    let column = 0;
    row.cells.forEach((cell, cellIndex) => {
      if (cell.merge === "restart") {
        let count = 1;
        for (let next = rowIndex + 1; next < table.rows.length; next += 1) {
          let at = 0;
          const below = table.rows[next].cells.find((candidate) => {
            const match = at === column;
            at += candidate.span;
            return match;
          });
          if (below?.merge !== "continue") break;
          count += 1;
        }
        result[rowIndex][cellIndex] = count;
      }
      column += cell.span;
    });
  });
  return result;
}

function CellView({ cell, rowSpan, padding, children }: { cell: Cell; rowSpan: number; padding: number; children: ReactNode }) {
  return (
    <td
      colSpan={cell.span}
      rowSpan={rowSpan}
      style={{
        borderTop: border(cell.top),
        borderBottom: border(cell.bottom),
        borderLeft: border(cell.left),
        borderRight: border(cell.right),
        backgroundColor: cell.fill ? `#${cell.fill}` : undefined,
        verticalAlign: cell.valign === "center" ? "middle" : cell.valign ?? "top",
        padding: `0 ${unit(padding)}`,
      }}
    >
      {children}
    </td>
  );
}

function TableView({ table, ...props }: { table: Table; doc: WordDocument; markers: Markers; source: Source; page: number; pages: number }) {
  const rowSpans = spans(table);
  const width = table.columns.reduce((sum, value) => sum + value, 0);
  return (
    <table
      className="border-collapse"
      style={{ tableLayout: "fixed", width: unit(width), marginTop: unit(Math.min(400, table.before ?? 0)), marginLeft: unit(table.indent ?? 0) }}
    >
      <colgroup>
        {table.columns.map((column, index) => (
          <col key={index} style={{ width: unit(column) }} />
        ))}
      </colgroup>
      <tbody>
        {table.rows.map((row, rowIndex) => (
          <tr key={rowIndex} style={{ height: row.height ? unit(row.height) : undefined }}>
            {row.cells.map((cell, cellIndex) =>
              cell.merge === "continue" ? null : (
                <CellView key={cellIndex} cell={cell} rowSpan={rowSpans[rowIndex][cellIndex]} padding={table.padding ?? 2}>
                  <Blocks {...props} blocks={cell.blocks} />
                </CellView>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Blocks({ blocks, ...props }: { blocks: Block[]; doc: WordDocument; markers: Markers; source: Source; page: number; pages: number }) {
  return blocks.map((block, index) =>
    block.kind === "paragraph" && block.frame ? (
      <div key={index} className="absolute z-1" style={{ left: unit(block.frame.x), top: unit(block.frame.y), width: unit(block.frame.width) }}>
        <ParagraphView paragraph={block} doc={props.doc} markers={props.markers} page={props.page} pages={props.pages} />
      </div>
    ) : block.kind === "paragraph" ? (
      <ParagraphView key={index} paragraph={block} doc={props.doc} markers={props.markers} page={props.page} pages={props.pages} />
    ) : block.kind === "picture" ? (
      <PictureView key={index} picture={block} source={props.source} />
    ) : (
      <TableView key={index} {...props} table={block} />
    ),
  );
}

export function WordPreview({ doc, source, limit = 40, label }: { doc: WordDocument; source: Source; limit?: number; label: (page: number) => string }) {
  const markers = useMemo(() => listMarkers(doc), [doc]);
  const pages = doc.pages.length;
  const start = doc.pageStart ?? 1;
  return (
    <div className="grid gap-4">
      {doc.pages.slice(0, limit).map((page, index) => (
        <div
          key={index}
          aria-label={label(index + 1)}
          className="@container mx-auto w-full overflow-hidden rounded-sm bg-white text-black shadow-sm ring-1 ring-black/10"
          style={{ maxWidth: `${Math.round(page.width * 1.4)}px` }}
        >
          <div
            className="relative"
            style={
              {
                "--pt": `calc(100cqw / ${page.width})`,
                aspectRatio: `${page.width} / ${page.height}`,
                fontFamily: family(doc.font, doc.font),
                fontSize: unit(doc.size),
                padding: `${unit(doc.margins.top)} ${unit(doc.margins.right)} ${unit(doc.margins.bottom)} ${unit(doc.margins.left)}`,
              } as CSSProperties
            }
          >
            {(index === 0 && doc.first ? doc.first.header : doc.header).length > 0 && (
              <div className="absolute" style={{ top: unit(doc.margins.header), left: unit(doc.margins.left), right: unit(doc.margins.right) }}>
                <Blocks blocks={index === 0 && doc.first ? doc.first.header : doc.header} doc={doc} markers={markers} source={source} page={index + start} pages={pages} />
              </div>
            )}
            <Blocks blocks={page.blocks} doc={doc} markers={markers} source={source} page={index + start} pages={pages} />
            {(index === 0 && doc.first ? doc.first.footer : doc.footer).length > 0 && (
              <div className="absolute" style={{ bottom: unit(doc.margins.footer), left: unit(doc.margins.left), right: unit(doc.margins.right) }}>
                <Blocks blocks={index === 0 && doc.first ? doc.first.footer : doc.footer} doc={doc} markers={markers} source={source} page={index + start} pages={pages} />
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
