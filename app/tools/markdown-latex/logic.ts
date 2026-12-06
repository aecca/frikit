import katex from "katex";

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(raw: string) {
  const trimmed = raw.trim();
  if (/^(?:https?:|mailto:|#)/i.test(trimmed)) return trimmed;
  return "";
}

function renderMath(expression: string, displayMode: boolean) {
  try {
    return katex.renderToString(expression.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return `<code>${escapeHtml(expression)}</code>`;
  }
}

export function renderMarkdownLatex(source: string) {
  const tokens: string[] = [];
  const stash = (html: string) => {
    const index = tokens.length;
    tokens.push(html);
    return `\u0000TOKEN${index}\u0000`;
  };
  const restore = (text: string) => text.replace(/\u0000TOKEN(\d+)\u0000/g, (_, idx) => tokens[Number(idx)] ?? "");

  let input = source.replace(/\r\n?/g, "\n");

  // 1) Fenced code blocks
  input = input.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang: string, code: string) => {
    const langAttr = lang ? ` data-lang="${escapeHtml(lang)}"` : "";
    return `\n\n${stash(`<pre${langAttr}><code>${escapeHtml(code.replace(/\n$/, ""))}</code></pre>`)}\n\n`;
  });

  // 2) Display math blocks $$...$$
  input = input.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => {
    return `\n\n${stash(`<div class="math-display">${renderMath(expr, true)}</div>`)}\n\n`;
  });

  function renderInline(raw: string) {
    const inlineTokens: string[] = [];
    const stashInline = (html: string) => {
      const idx = inlineTokens.length;
      inlineTokens.push(html);
      return `\u0001INL${idx}\u0001`;
    };

    // Inline code
    let text = raw.replace(/`([^`\n]+)`/g, (_, code: string) => stashInline(`<code>${escapeHtml(code)}</code>`));

    // Escaped literal dollar \$
    text = text.replace(/\\\$/g, () => stashInline("$"));

    // Inline math $...$ (must not start/end with space, stays on single line)
    text = text.replace(/\$(?!\s)([^$\n]+?)(?<!\s)\$/g, (_, expr: string) => stashInline(renderMath(expr, false)));

    // Escape remaining prose
    text = escapeHtml(text);

    // Links [label](url)
    text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
      const safe = safeUrl(url);
      if (!safe) return label;
      return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });

    // Strong, em, strikethrough
    text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>");
    text = text.replace(/~~([^~]+)~~/g, "<del>$1</del>");

    return restore(text.replace(/\u0001INL(\d+)\u0001/g, (_, idx) => inlineTokens[Number(idx)] ?? ""));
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

    // Standalone stashed block
    if (/^\u0000TOKEN\d+\u0000$/.test(line.trim())) {
      out.push(restore(line.trim()));
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(?:---|\*\*\*|___)\s*$/.test(line.trim())) {
      out.push("<hr />");
      i += 1;
      continue;
    }

    // Headings
    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
      i += 1;
      continue;
    }

    // Blockquote
    if (line.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) {
        quoteLines.push(lines[i].replace(/^>\s?/, ""));
        i += 1;
      }
      out.push(`<blockquote><p>${renderInline(quoteLines.join(" "))}</p></blockquote>`);
      continue;
    }

    // Pipe table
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

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(/^\s*[-*]\s+/, ""))}</li>`);
        i += 1;
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(/^\s*\d+\.\s+/, ""))}</li>`);
        i += 1;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    // Paragraph
    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(?:#{1,4}\s|>|\s*[-*]\s|\s*\d+\.\s|---|\*\*\*|___|\u0000TOKEN\d+\u0000$)/.test(lines[i])
    ) {
      paragraph.push(lines[i]);
      i += 1;
    }
    out.push(`<p>${renderInline(paragraph.join(" "))}</p>`);
  }

  return out.join("\n");
}

export function buildPrintableHtml(title: string, bodyHtml: string) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 740px; margin: 2.5rem auto; padding: 0 1.5rem; color: #1a1918; line-height: 1.65; }
  h1, h2, h3, h4 { line-height: 1.25; margin-top: 1.5em; margin-bottom: 0.5em; }
  h1 { font-size: 1.85rem; border-bottom: 1px solid #e5e5e5; padding-bottom: 0.35rem; }
  h2 { font-size: 1.35rem; }
  pre { background: #f5f5f4; padding: 0.85rem 1rem; border-radius: 8px; overflow-x: auto; font-size: 0.88rem; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.9em; background: #f5f5f4; padding: 0.12em 0.35em; border-radius: 4px; }
  pre code { background: none; padding: 0; }
  blockquote { border-left: 3px solid #d4d4d4; margin: 1rem 0; padding-left: 1rem; color: #525252; }
  table { border-collapse: collapse; width: 100%; margin: 1rem 0; }
  th, td { border: 1px solid #e5e5e5; padding: 0.45rem 0.65rem; text-align: left; }
  th { background: #fafaf9; font-weight: 600; }
  .math-display { margin: 1.1rem 0; overflow-x: auto; text-align: center; }
  @media print { body { margin: 0; max-width: none; } }
</style>
</head>
<body>${bodyHtml}</body>
</html>`;
}
