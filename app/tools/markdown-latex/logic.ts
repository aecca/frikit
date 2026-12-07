import katex from "katex";

export type MathOutput = "html" | "mathml";

type Fence = { kind: "fence"; start: number; end: number; lang: string; code: string };
type CodeSpan = { kind: "code"; start: number; end: number; code: string };
type Dollar = { kind: "dollar"; start: number; end: number };
export type MathRegion = { kind: "math"; start: number; end: number; from: number; to: number; display: boolean };
type Piece = Fence | CodeSpan | Dollar | MathRegion;

export type Snippet = { math: string; display: boolean } | { block: string };

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function unescapeHtml(text: string) {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function safeUrl(raw: string) {
  const trimmed = raw.trim();
  if (/^(?:https?:|mailto:|#)/i.test(trimmed)) return trimmed;
  return "";
}

function renderMath(expression: string, displayMode: boolean, output: MathOutput) {
  try {
    return katex.renderToString(expression.trim(), {
      displayMode,
      output: output === "mathml" ? "mathml" : "htmlAndMathml",
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return `<code>${escapeHtml(expression)}</code>`;
  }
}

function paragraphEnds(text: string, at: number) {
  if (text[at] !== "\n") return false;
  let next = at + 1;
  while (text[next] === " " || text[next] === "\t") next += 1;
  return next >= text.length || text[next] === "\n";
}

function closeMath(text: string, from: number, closer: string) {
  for (let at = from; at < text.length; at += 1) {
    if (text.startsWith(closer, at)) return at;
    if (text[at] === "\\") at += 1;
    else if (paragraphEnds(text, at)) return -1;
  }
  return -1;
}

function closeDollar(text: string, from: number) {
  for (let at = from; at < text.length; at += 1) {
    const char = text[at];
    if (char === "\\") at += 1;
    else if (paragraphEnds(text, at)) return -1;
    else if (char === "$" && !/\s/.test(text[at - 1]) && !/\d/.test(text[at + 1] ?? "")) return at;
  }
  return -1;
}

function closeTicks(text: string, from: number, run: number) {
  for (let at = from; at < text.length; at += 1) {
    if (paragraphEnds(text, at)) return -1;
    if (text[at] !== "`") continue;
    let end = at;
    while (text[end] === "`") end += 1;
    if (end - at === run) return at;
    at = end - 1;
  }
  return -1;
}

const fenceLine = /( {0,3})(`{3,}|~{3,})([^\n]*)(?:\n|$)/y;

function openFence(text: string, start: number): Fence | null {
  fenceLine.lastIndex = start;
  const open = fenceLine.exec(text);
  if (!open) return null;
  const [, , marks, info] = open;
  if (marks[0] === "`" && info.includes("`")) return null;
  const lang = info.trim().split(/\s+/)[0] ?? "";
  const closing = new RegExp(`^ {0,3}\\${marks[0]}{${marks.length},}[ \\t]*$`);
  const from = fenceLine.lastIndex;
  let cursor = from;
  while (cursor < text.length) {
    const lineEnd = text.indexOf("\n", cursor);
    const stop = lineEnd < 0 ? text.length : lineEnd;
    if (closing.test(text.slice(cursor, stop))) {
      return { kind: "fence", start, end: lineEnd < 0 ? text.length : lineEnd + 1, lang, code: text.slice(from, cursor).replace(/\n$/, "") };
    }
    cursor = stop + 1;
  }
  return { kind: "fence", start, end: text.length, lang, code: text.slice(from).replace(/\n$/, "") };
}

function codeText(raw: string) {
  const flat = raw.replace(/\n/g, " ");
  return /^ .*[^ ].* $/.test(flat) ? flat.slice(1, -1) : flat;
}

function scan(text: string) {
  const pieces: Piece[] = [];
  let at = 0;
  while (at < text.length) {
    if (at === 0 || text[at - 1] === "\n") {
      const fence = openFence(text, at);
      if (fence) {
        pieces.push(fence);
        at = fence.end;
        continue;
      }
    }
    const char = text[at];
    if (char === "`") {
      let run = 1;
      while (text[at + run] === "`") run += 1;
      const close = closeTicks(text, at + run, run);
      if (close >= 0) {
        pieces.push({ kind: "code", start: at, end: close + run, code: codeText(text.slice(at + run, close)) });
        at = close + run;
      } else {
        at += run;
      }
      continue;
    }
    if (char === "\\") {
      const next = text[at + 1];
      if (next === "$") {
        pieces.push({ kind: "dollar", start: at, end: at + 2 });
      } else if (next === "(" || next === "[") {
        const close = closeMath(text, at + 2, next === "(" ? "\\)" : "\\]");
        if (close >= 0 && text.slice(at + 2, close).trim()) {
          pieces.push({ kind: "math", start: at, end: close + 2, from: at + 2, to: close, display: next === "[" });
          at = close + 2;
          continue;
        }
      }
      at += 2;
      continue;
    }
    if (char === "$") {
      if (text[at + 1] === "$") {
        const close = closeMath(text, at + 2, "$$");
        if (close >= 0 && text.slice(at + 2, close).trim()) {
          pieces.push({ kind: "math", start: at, end: close + 2, from: at + 2, to: close, display: true });
          at = close + 2;
        } else {
          at += 2;
        }
        continue;
      }
      if (at + 1 < text.length && !/\s/.test(text[at + 1])) {
        const close = closeDollar(text, at + 1);
        if (close >= 0) {
          pieces.push({ kind: "math", start: at, end: close + 1, from: at + 1, to: close, display: false });
          at = close + 1;
          continue;
        }
      }
    }
    at += 1;
  }
  return pieces;
}

export function mathRegions(source: string) {
  return scan(source).filter((piece): piece is MathRegion => piece.kind === "math");
}

export function renderMarkdownLatex(source: string, output: MathOutput = "html") {
  const text = source.replace(/\r\n?/g, "\n");
  const blocks: string[] = [];
  const inlines: string[] = [];
  const block = (html: string) => `\n\n\u0000B${blocks.push(html) - 1}\u0000\n\n`;
  const inline = (html: string) => `\u0001I${inlines.push(html) - 1}\u0001`;
  const restore = (html: string) =>
    html.replace(/\u0000B(\d+)\u0000/g, (_, index) => blocks[Number(index)] ?? "").replace(/\u0001I(\d+)\u0001/g, (_, index) => inlines[Number(index)] ?? "");

  let input = "";
  let consumed = 0;
  for (const piece of scan(text)) {
    input += text.slice(consumed, piece.start);
    consumed = piece.end;
    if (piece.kind === "fence") {
      const lang = piece.lang ? ` data-lang="${escapeHtml(piece.lang)}"` : "";
      input += block(`<pre${lang}><code>${escapeHtml(piece.code)}</code></pre>`);
    } else if (piece.kind === "code") {
      input += inline(`<code>${escapeHtml(piece.code)}</code>`);
    } else if (piece.kind === "dollar") {
      input += inline("$");
    } else if (piece.display) {
      input += block(`<div class="math-display">${renderMath(text.slice(piece.from, piece.to), true, output)}</div>`);
    } else {
      input += inline(renderMath(text.slice(piece.from, piece.to), false, output));
    }
  }
  input += text.slice(consumed);

  function renderInline(raw: string) {
    let html = escapeHtml(raw);
    html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
      const safe = safeUrl(unescapeHtml(url));
      if (!safe) return label;
      return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });
    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>");
    html = html.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    return restore(html);
  }

  const lines = input.split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") {
      i += 1;
      continue;
    }

    if (/^\u0000B\d+\u0000$/.test(line.trim())) {
      out.push(restore(line.trim()));
      i += 1;
      continue;
    }

    if (/^(?:---|\*\*\*|___)\s*$/.test(line.trim())) {
      out.push("<hr />");
      i += 1;
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
      i += 1;
      continue;
    }

    if (line.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) {
        quoteLines.push(lines[i].replace(/^>\s?/, ""));
        i += 1;
      }
      out.push(`<blockquote><p>${renderInline(quoteLines.join(" "))}</p></blockquote>`);
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const parseRow = (raw: string) =>
        raw
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((cell) => cell.trim());
      const head = parseRow(line);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim() !== "") {
        bodyRows.push(parseRow(lines[i]));
        i += 1;
      }
      out.push(
        `<table><thead><tr>${head.map((c) => `<th>${renderInline(c)}</th>`).join("")}</tr></thead><tbody>${bodyRows
          .map((r) => `<tr>${head.map((_, idx) => `<td>${renderInline(r[idx] ?? "")}</td>`).join("")}</tr>`)
          .join("")}</tbody></table>`,
      );
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(/^\s*[-*]\s+/, ""))}</li>`);
        i += 1;
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(/^\s*\d+\.\s+/, ""))}</li>`);
        i += 1;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(?:#{1,4}\s|>|\s*[-*]\s|\s*\d+\.\s|---|\*\*\*|___|\u0000B\d+\u0000$)/.test(lines[i])
    ) {
      paragraph.push(lines[i]);
      i += 1;
    }
    out.push(`<p>${renderInline(paragraph.join(" "))}</p>`);
  }

  return out.join("\n");
}

export function documentTitle(source: string) {
  const heading = /^#{1,4}[ \t]+(.+)$/m.exec(source);
  if (!heading) return null;
  const plain = heading[1]
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\$+|\\[()[\]]|[*_`~]+/g, "")
    .trim();
  return plain || null;
}

function splice(source: string, start: number, end: number, insert: string) {
  return { text: source.slice(0, start) + insert + source.slice(end), caret: start + insert.length };
}

function spliceBlock(source: string, at: number, end: number, body: string) {
  const before = source.slice(0, at).replace(/[ \t]+$/, "");
  const after = source.slice(end).replace(/^[ \t]+/, "");
  const lead = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const trail = after === "" ? "\n" : after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  return { text: before + lead + body + trail + after, caret: before.length + lead.length + body.length };
}

export function insertSnippet(source: string, start: number, end: number, snippet: Snippet) {
  const region = mathRegions(source).find((piece) => piece.from <= start && start <= piece.to);
  if ("math" in snippet && region) return splice(source, start, Math.min(end, region.to), snippet.math);
  if ("math" in snippet && !snippet.display) {
    const spacer = /\d/.test(source[end] ?? "") ? " " : "";
    return splice(source, start, end, `$${snippet.math}$${spacer}`);
  }
  const body = "math" in snippet ? `$$\n${snippet.math}\n$$` : snippet.block;
  if (region) return spliceBlock(source, region.end, region.end, body);
  return spliceBlock(source, start, end, body);
}

export function buildPrintableHtml(title: string, bodyHtml: string, lang = "es", extraCss = "") {
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; max-width: 740px; margin: 2.5rem auto; padding: 0 1.5rem; color: #1a1918; background: #fff; line-height: 1.65; }
  h1, h2, h3, h4 { line-height: 1.25; margin-top: 1.5em; margin-bottom: 0.5em; break-after: avoid; }
  h1 { font-size: 1.85rem; border-bottom: 1px solid #e5e5e5; padding-bottom: 0.35rem; }
  h2 { font-size: 1.35rem; }
  pre { background: #f5f5f4; padding: 0.85rem 1rem; border-radius: 8px; overflow-x: auto; font-size: 0.88rem; white-space: pre-wrap; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.9em; background: #f5f5f4; padding: 0.12em 0.35em; border-radius: 4px; }
  pre code { background: none; padding: 0; }
  blockquote { border-left: 3px solid #d4d4d4; margin: 1rem 0; padding-left: 1rem; color: #525252; }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
  th, td { border: 1px solid #e5e5e5; padding: 0.45rem 0.65rem; text-align: left; }
  th { background: #fafaf9; font-weight: 600; }
  a { color: inherit; }
  .math-display { margin: 1.1rem 0; overflow-x: auto; overflow-y: hidden; text-align: center; }
  math { font-size: 1.1em; }
  pre, table, blockquote, .math-display { break-inside: avoid; }
  @page { margin: 18mm 16mm; }
  @media print { body { margin: 0; max-width: none; padding: 0; } a { text-decoration: none; } }
</style>${extraCss ? `\n<style>\n${extraCss}\n</style>` : ""}
</head>
<body>
${bodyHtml}
</body>
</html>`;
}
