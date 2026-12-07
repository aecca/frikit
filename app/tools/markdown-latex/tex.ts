type Group = { value: string; end: number };
type Macro = { args: number; optional?: string; body: string };
type Theorem = { label: string; counter: string; numbered: boolean };

const sections: Record<string, string> = { part: "#", chapter: "#", section: "##", subsection: "###", subsubsection: "####" };

const wrappers: Record<string, string> = { textbf: "**", textit: "*", emph: "*", textsl: "*", texttt: "`" };

const unwrapped = new Set(["textrm", "textsf", "textup", "textnormal", "textmd", "textsc", "underline", "uline", "mbox", "hbox", "fbox", "text"]);

const dropped: Record<string, number> = {
  label: 1,
  vspace: 1,
  hspace: 1,
  index: 1,
  thispagestyle: 1,
  pagestyle: 1,
  pagenumbering: 1,
  bibliographystyle: 1,
  nocite: 1,
  markright: 1,
  setcounter: 2,
  setlength: 2,
  addtolength: 2,
  markboth: 2,
  addcontentsline: 3,
};

const declarations = new Set([
  "maketitle",
  "tableofcontents",
  "listoffigures",
  "listoftables",
  "newpage",
  "clearpage",
  "cleardoublepage",
  "noindent",
  "indent",
  "centering",
  "raggedright",
  "raggedleft",
  "bigskip",
  "medskip",
  "smallskip",
  "hfill",
  "vfill",
  "null",
  "small",
  "footnotesize",
  "scriptsize",
  "tiny",
  "normalsize",
  "large",
  "Large",
  "LARGE",
  "huge",
  "Huge",
  "bfseries",
  "itshape",
  "ttfamily",
  "rmfamily",
  "sffamily",
  "mdseries",
  "upshape",
  "scshape",
  "slshape",
  "normalfont",
  "selectfont",
  "protect",
  "onecolumn",
  "twocolumn",
  "appendix",
  "frontmatter",
  "mainmatter",
  "backmatter",
  "linebreak",
  "pagebreak",
  "nopagebreak",
  "sloppy",
  "fussy",
  "par",
]);

const symbols: Record<string, string> = {
  ss: "ß",
  o: "ø",
  O: "Ø",
  ae: "æ",
  AE: "Æ",
  oe: "œ",
  OE: "Œ",
  aa: "å",
  AA: "Å",
  l: "ł",
  L: "Ł",
  i: "ı",
  ldots: "…",
  dots: "…",
  textellipsis: "…",
  LaTeX: "LaTeX",
  LaTeXe: "LaTeX2ε",
  TeX: "TeX",
  textbackslash: "\\",
  textasciitilde: "~",
  textasciicircum: "^",
  textbar: "|",
  textless: "<",
  textgreater: ">",
  textendash: "–",
  textemdash: "—",
  textquoteleft: "‘",
  textquoteright: "’",
  textquotedblleft: "“",
  textquotedblright: "”",
  S: "§",
  P: "¶",
  copyright: "©",
  textregistered: "®",
  texttrademark: "™",
  euro: "€",
  pounds: "£",
  textdegree: "°",
  quad: " ",
  qquad: "  ",
  newline: "\n",
};

const accents: Record<string, string> = {
  "'": "́",
  "`": "̀",
  "^": "̂",
  '"': "̈",
  "~": "̃",
  "=": "̄",
  ".": "̇",
  u: "̆",
  v: "̌",
  H: "̋",
  c: "̧",
  r: "̊",
  k: "̨",
  d: "̣",
};

const styles: Record<string, string> = { bf: "**", bfseries: "**", it: "*", itshape: "*", em: "*", sl: "*", slshape: "*", tt: "`", ttfamily: "`" };

const tables: Record<string, number> = { tabular: 1, "tabular*": 2, tabularx: 2, tabulary: 2, longtable: 1 };

function skipSpaces(text: string, at: number) {
  let next = at;
  while (next < text.length && /\s/.test(text[next])) next += 1;
  return next;
}

function readGroup(text: string, from: number): Group | null {
  const at = skipSpaces(text, from);
  if (text[at] !== "{") return null;
  let depth = 0;
  for (let index = at; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\") index += 1;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return { value: text.slice(at + 1, index), end: index + 1 };
    }
  }
  return null;
}

function readOptional(text: string, from: number): Group | null {
  const at = skipSpaces(text, from);
  if (text[at] !== "[") return null;
  let depth = 0;
  for (let index = at + 1; index < text.length; index += 1) {
    const char = text[index];
    if (char === "\\") index += 1;
    else if (char === "{") depth += 1;
    else if (char === "}") depth -= 1;
    else if (char === "]" && depth === 0) return { value: text.slice(at + 1, index), end: index + 1 };
  }
  return null;
}

function readArgument(text: string, from: number): Group | null {
  const group = readGroup(text, from);
  if (group) return group;
  const at = skipSpaces(text, from);
  if (at >= text.length) return null;
  if (text[at] === "\\") {
    const name = /^\\(?:[A-Za-z]+|.)/.exec(text.slice(at, at + 40));
    return name ? { value: name[0], end: at + name[0].length } : null;
  }
  return { value: text[at], end: at + 1 };
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function takeMacros(text: string) {
  const macros = new Map<string, Macro>();
  const pattern = /\\(newcommand|renewcommand|providecommand|DeclareMathOperator|def)(\*?)/g;
  let out = "";
  let consumed = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const [whole, kind, star] = match;
    let at = match.index + whole.length;
    let name: string | undefined;
    const braced = readGroup(text, at);
    if (braced && kind !== "def") {
      name = /^\s*\\([A-Za-z]+)\s*$/.exec(braced.value)?.[1];
      at = braced.end;
    } else {
      const bare = /^\s*\\([A-Za-z]+)/.exec(text.slice(at, at + 80));
      name = bare?.[1];
      at += bare?.[0].length ?? 0;
    }
    if (!name) continue;
    let args = 0;
    let optional: string | undefined;
    if (kind === "def") {
      const params = /^(?:#\d)*/.exec(text.slice(at, at + 20))?.[0] ?? "";
      args = params.length / 2;
      at += params.length;
    } else if (kind !== "DeclareMathOperator") {
      const count = readOptional(text, at);
      if (count) {
        args = Number.parseInt(count.value, 10) || 0;
        at = count.end;
        const fallback = readOptional(text, at);
        if (fallback) {
          optional = fallback.value;
          at = fallback.end;
        }
      }
    }
    const body = readGroup(text, at);
    if (!body) continue;
    macros.set(name, {
      args: optional === undefined ? args : Math.max(args - 1, 0),
      optional,
      body: kind === "DeclareMathOperator" ? `\\operatorname${star}{${body.value}}` : body.value,
    });
    out += text.slice(consumed, match.index);
    consumed = body.end;
    pattern.lastIndex = body.end;
  }
  return { text: out + text.slice(consumed), macros };
}

function expandMacros(source: string, macros: Map<string, Macro>) {
  if (macros.size === 0) return source;
  const names = [...macros.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp);
  const pattern = new RegExp(`\\\\(${names.join("|")})(?![A-Za-z])`, "g");
  let text = source;
  for (let round = 0; round < 12 && text.length < 2_000_000; round += 1) {
    let out = "";
    let consumed = 0;
    pattern.lastIndex = 0;
    for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
      const macro = macros.get(match[1]);
      if (!macro) continue;
      let at = match.index + match[0].length;
      const values: string[] = [];
      if (macro.optional !== undefined) {
        const given = readOptional(text, at);
        values.push(given ? given.value : macro.optional);
        if (given) at = given.end;
      }
      let complete = true;
      for (let index = 0; index < macro.args; index += 1) {
        const value = readArgument(text, at);
        if (!value) {
          complete = false;
          break;
        }
        values.push(value.value);
        at = value.end;
      }
      if (!complete) continue;
      out += text.slice(consumed, match.index) + macro.body.replace(/#(\d)/g, (_, digit: string) => values[Number(digit) - 1] ?? "");
      consumed = at;
      pattern.lastIndex = at;
    }
    if (consumed === 0) break;
    text = out + text.slice(consumed);
  }
  return text;
}

function takeTheorems(text: string) {
  const theorems = new Map<string, Theorem>();
  const pattern = /\\newtheorem(\*?)/g;
  let out = "";
  let consumed = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const name = readGroup(text, match.index + match[0].length);
    if (!name) continue;
    let at = name.end;
    const shared = readOptional(text, at);
    if (shared) at = shared.end;
    const label = readGroup(text, at);
    if (!label) continue;
    at = label.end;
    const within = readOptional(text, at);
    if (within) at = within.end;
    const counter = shared ? theorems.get(shared.value.trim())?.counter ?? shared.value.trim() : name.value.trim();
    theorems.set(name.value.trim(), { label: label.value.trim(), counter, numbered: match[1] !== "*" });
    out += text.slice(consumed, match.index);
    consumed = at;
    pattern.lastIndex = at;
  }
  return { text: out + text.slice(consumed), theorems };
}

function commandArgument(text: string, name: string) {
  const match = new RegExp(`\\\\${name}(?![A-Za-z])\\s*(?:\\[[^\\]]*\\])?`).exec(text);
  if (!match) return null;
  return readGroup(text, match.index + match[0].length)?.value ?? null;
}

function removeCommand(text: string, name: string) {
  const match = new RegExp(`\\\\${name}(?![A-Za-z])\\s*(?:\\[[^\\]]*\\])?`).exec(text);
  if (!match) return text;
  const group = readGroup(text, match.index + match[0].length);
  return group ? text.slice(0, match.index) + text.slice(group.end) : text;
}

function stripLabels(math: string) {
  return math.replace(/\\label\s*\{[^{}]*\}/g, "").trim();
}

function findDollar(text: string, from: number, display: boolean) {
  for (let at = from; at < text.length; at += 1) {
    if (text[at] === "\\") at += 1;
    else if (text[at] === "$" && (!display || text[at + 1] === "$")) return at;
  }
  return -1;
}

function stashMath(source: string, keep: (text: string) => string) {
  const display = (math: string) => {
    const body = stripLabels(math);
    return body ? `\n\n${keep(`$$\n${body}\n$$`)}\n\n` : "";
  };
  const inline = (math: string, next: string | undefined) => {
    const body = stripLabels(math).replace(/\s*\n\s*/g, " ");
    if (!body) return "";
    return keep(/\d/.test(next ?? "") ? `\\(${body}\\)` : `$${body}$`);
  };
  const text = source.replace(
    /\\begin\{(equation|align|alignat|gather|multline|flalign|eqnarray|displaymath|math)(\*?)\}([\s\S]*?)\\end\{\1\2\}/g,
    (match: string, env: string, star: string, body: string, offset: number, whole: string) => {
      if (env === "math") return inline(body, whole[offset + match.length]);
      if (env === "equation" || env === "displaymath") return display(body);
      if (env === "multline") return display(`\\begin{gather*}${body}\\end{gather*}`);
      if (env === "flalign") return display(`\\begin{align*}${body}\\end{align*}`);
      if (env === "eqnarray") return display(`\\begin{array}{rcl}${body}\\end{array}`);
      return display(`\\begin{${env}${star}}${body}\\end{${env}${star}}`);
    },
  );
  let out = "";
  let at = 0;
  while (at < text.length) {
    const char = text[at];
    if (char === "\\") {
      const next = text[at + 1];
      if (next === "(" || next === "[") {
        const close = text.indexOf(next === "(" ? "\\)" : "\\]", at + 2);
        if (close >= 0) {
          out += next === "(" ? inline(text.slice(at + 2, close), text[close + 2]) : display(text.slice(at + 2, close));
          at = close + 2;
          continue;
        }
      }
      out += text.slice(at, at + 2);
      at += 2;
      continue;
    }
    if (char === "$") {
      const double = text[at + 1] === "$";
      const close = findDollar(text, at + (double ? 2 : 1), double);
      if (close >= 0) {
        const body = text.slice(at + (double ? 2 : 1), close);
        out += double ? display(body) : inline(body, text[close + 1]);
        at = close + (double ? 2 : 1);
        continue;
      }
    }
    out += char;
    at += 1;
  }
  return out;
}

function splitCells(row: string) {
  const cells: string[] = [];
  let current = "";
  let depth = 0;
  for (let at = 0; at < row.length; at += 1) {
    const char = row[at];
    if (char === "\\") {
      current += row.slice(at, at + 2);
      at += 1;
      continue;
    }
    if (char === "{") depth += 1;
    if (char === "}") depth -= 1;
    if (char === "&" && depth === 0) {
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current);
  return cells.flatMap((cell) => {
    const span = /^\s*\\multicolumn\s*\{(\d+)\}\s*\{[^{}]*\}\s*\{([\s\S]*)\}\s*$/.exec(cell);
    const value = (span ? span[2] : cell)
      .replace(/\\multirow\s*\{[^{}]*\}\s*\{[^{}]*\}\s*\{([\s\S]*)\}/, "$1")
      .replace(/\s+/g, " ")
      .replace(/\|/g, "∣")
      .trim();
    return span ? [value, ...Array<string>(Math.max(Number(span[1]) - 1, 0)).fill("")] : [value];
  });
}

function tableToMarkdown(body: string) {
  const rows = body
    .replace(/\\tabularnewline(?![A-Za-z])/g, "\\\\")
    .replace(/\\(?:hline|toprule|midrule|bottomrule|endhead|endfirsthead|endfoot|endlastfoot)(?![A-Za-z])/g, "")
    .replace(/\\(?:cline|cmidrule)(?:\([^)]*\))?\s*\{[^{}]*\}/g, "")
    .split(/\\\\(?:\s*\[[^\]]*\])?/)
    .map((row) => row.trim())
    .filter((row) => row !== "")
    .map(splitCells);
  if (rows.length === 0) return "";
  const width = Math.max(...rows.map((row) => row.length));
  const line = (row: string[]) => `| ${Array.from({ length: width }, (_, index) => row[index] ?? "").join(" | ")} |`;
  return [line(rows[0]), `|${Array<string>(width).fill("\u0004").join("|")}|`, ...rows.slice(1).map(line)].join("\n");
}

function convertTables(text: string) {
  const begin = /\\begin\{(tabular\*?|tabularx|tabulary|longtable)\}/g;
  let out = "";
  let consumed = 0;
  for (let match = begin.exec(text); match; match = begin.exec(text)) {
    const env = match[1];
    let at = match.index + match[0].length;
    const position = readOptional(text, at);
    if (position) at = position.end;
    let complete = true;
    for (let index = 0; index < tables[env]; index += 1) {
      const group = readGroup(text, at);
      if (!group) {
        complete = false;
        break;
      }
      at = group.end;
    }
    const closing = `\\end{${env}}`;
    const close = text.indexOf(closing, at);
    if (!complete || close < 0) continue;
    out += `${text.slice(consumed, match.index)}\n\n${tableToMarkdown(text.slice(at, close))}\n\n`;
    consumed = close + closing.length;
    begin.lastIndex = consumed;
  }
  return out + text.slice(consumed);
}

function convertLists(source: string) {
  const text = source
    .replace(/\\begin\{thebibliography\}\s*\{[^{}]*\}/g, "\\begin{itemize}")
    .replace(/\\end\{thebibliography\}/g, "\\end{itemize}")
    .replace(/\\bibitem\s*(?:\[[^\]]*\])?\s*\{[^{}]*\}/g, "\\item ")
    .replace(/\\begin\{(itemize|enumerate|description)\}(?:\s*\[[^\]]*\])?/g, "\n\u0003$1\n")
    .replace(/\\end\{(?:itemize|enumerate|description)\}/g, "\n\u0003end\n")
    .replace(/\s*\\item(?![A-Za-z])\s*/g, "\n\\item ");
  const stack: string[] = [];
  const lines: string[] = [];
  let inItem = false;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("\u0003")) {
      const kind = line.slice(1);
      if (kind === "end") stack.pop();
      else stack.push(kind);
      inItem = false;
      if (stack.length === 0) lines.push("");
      continue;
    }
    if (stack.length === 0) {
      lines.push(raw);
      continue;
    }
    if (line.startsWith("\\item")) {
      let rest = line.slice(5).trim();
      let label = "";
      const optional = readOptional(rest, 0);
      if (optional) {
        label = optional.value.trim();
        rest = rest.slice(optional.end).trim();
      }
      const marker = stack.at(-1) === "enumerate" ? "1." : "-";
      lines.push(`${"  ".repeat(stack.length - 1)}${marker} ${label ? `**${label}** ` : ""}${rest}`);
      inItem = true;
      continue;
    }
    if (!line) continue;
    if (inItem) lines[lines.length - 1] += ` ${line}`;
    else lines.push(line);
  }
  return lines.join("\n");
}

function convertQuotes(text: string) {
  return text.replace(/\\begin\{(quote|quotation|verse)\}([\s\S]*?)\\end\{\1\}/g, (_, _env: string, body: string) => {
    const lines = body
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `> ${line}`);
    return `\n\n${lines.join("\n")}\n\n`;
  });
}

function convertEnvironments(text: string, theorems: Map<string, Theorem>) {
  const counters = new Map<string, number>();
  const layout = text
    .replace(
      /\\(?:begin|end)\{(?:figure|table|center|flushleft|flushright|abstract|small|footnotesize|singlespace|onehalfspace|doublespace|document)\*?\}(?:\s*\[[^\]]*\])?/g,
      "\n\n",
    )
    .replace(/\\begin\{minipage\}(?:\s*\[[^\]]*\])*\s*\{[^{}]*\}/g, "\n\n")
    .replace(/\\end\{minipage\}/g, "\n\n");
  if (theorems.size === 0) return layout;
  const names = [...theorems.keys()].map(escapeRegExp).join("|");
  return layout
    .replace(new RegExp(`\\\\begin\\{(${names})\\}(?:\\s*\\[([^\\]]*)\\])?\\s*`, "g"), (_, name: string, note: string | undefined) => {
      const theorem = theorems.get(name);
      if (!theorem) return "";
      let label = theorem.label;
      if (theorem.numbered) {
        const count = (counters.get(theorem.counter) ?? 0) + 1;
        counters.set(theorem.counter, count);
        label += ` ${count}`;
      }
      return `\n\n**${label}${note ? ` (${note.trim()})` : ""}.** `;
    })
    .replace(new RegExp(`\\\\end\\{(?:${names})\\}`, "g"), "\n\n");
}

function accent(mark: string, value: string) {
  const base = value === "\\i" ? "i" : value === "\\j" ? "j" : value;
  if (!/^[A-Za-z]$/.test(base)) return null;
  return `${base}${accents[mark]}`.normalize("NFC");
}

function convert(text: string): string {
  let out = "";
  let at = 0;
  while (at < text.length) {
    const char = text[at];
    if (char === "\\") {
      const word = /^[A-Za-z]+/.exec(text.slice(at + 1, at + 41))?.[0];
      if (!word) {
        const next = text[at + 1] ?? "";
        if (next === "\\") {
          let end = at + 2;
          if (text[end] === "*") end += 1;
          const space = readOptional(text, end);
          out += "\n";
          at = space && /^\s*[\d.]+\s*[a-z]{2}\s*$/.test(space.value) ? space.end : end;
          continue;
        }
        if (accents[next] && !/[A-Za-z]/.test(next)) {
          const value = readArgument(text, at + 2);
          const combined = value ? (value.value === "" ? next : accent(next, value.value)) : null;
          if (value && combined) {
            out += combined;
            at = value.end;
            continue;
          }
        }
        if ("%&_#{}".includes(next) && next) out += next;
        else if (next === "$") out += "\\$";
        else if (next === " " || next === "\n" || next === "," || next === ";" || next === ":") out += " ";
        else if (next === "-" || next === "@" || next === "/" || next === "!") out += "";
        else out += `\\${next}`;
        at += 2;
        continue;
      }
      let end = at + 1 + word.length;
      const starred = text[end] === "*";
      if (starred) end += 1;
      const result = command(word, text, end);
      if (result) {
        out += result.text;
        at = result.end;
        continue;
      }
      let rawEnd = end;
      for (;;) {
        const next = readOptional(text, rawEnd) ?? readGroup(text, rawEnd);
        if (!next || skipSpaces(text, rawEnd) !== rawEnd) break;
        rawEnd = next.end;
      }
      out += text.slice(at, rawEnd);
      at = rawEnd;
      continue;
    }
    if (char === "{") {
      const group = readGroup(text, at);
      if (!group) {
        at += 1;
        continue;
      }
      const style = /^\s*\\([A-Za-z]+)(?![A-Za-z])\s*/.exec(group.value);
      const mark = style ? styles[style[1]] : undefined;
      if (style && mark !== undefined) {
        const inner = convert(group.value.slice(style[0].length)).trim();
        out += inner ? `${mark}${inner}${mark}` : "";
      } else {
        out += convert(group.value);
      }
      at = group.end;
      continue;
    }
    if (char === "}") {
      at += 1;
      continue;
    }
    const pair = text.slice(at, at + 3);
    if (pair === "---") {
      out += "—";
      at += 3;
      continue;
    }
    const two = pair.slice(0, 2);
    const replaced = { "--": "–", "``": "“", "''": "”", "?`": "¿", "!`": "¡", "<<": "«", ">>": "»" }[two];
    if (replaced) {
      out += replaced;
      at += 2;
      continue;
    }
    out += char === "~" ? " " : char === "`" ? "‘" : char;
    at += 1;
  }
  return out;
}

function command(name: string, text: string, from: number): { text: string; end: number } | null {
  if (declarations.has(name)) return { text: "", end: from };
  if (symbols[name] !== undefined) {
    const end = readGroup(text, from)?.value === "" ? (readGroup(text, from)?.end ?? from) : from;
    return { text: symbols[name], end };
  }
  if (name in dropped) {
    let end = from;
    const optional = readOptional(text, end);
    if (optional) end = optional.end;
    for (let index = 0; index < dropped[name]; index += 1) {
      const group = readGroup(text, end);
      if (!group) return null;
      end = group.end;
    }
    return { text: "", end };
  }
  if (accents[name] && /^[A-Za-z]$/.test(name)) {
    const value = readArgument(text, from);
    const combined = value ? accent(name, value.value) : null;
    return value && combined ? { text: combined, end: value.end } : null;
  }
  let end = from;
  if (sections[name] || name === "paragraph" || name === "subparagraph" || name === "caption") {
    const short = readOptional(text, end);
    if (short) end = short.end;
  }
  const first = readGroup(text, end);
  if (!first) return null;
  const value = () => convert(first.value).replace(/\s*\n\s*/g, " ").trim();
  if (sections[name]) return { text: `\n\n${sections[name]} ${value()}\n\n`, end: first.end };
  if (name === "paragraph" || name === "subparagraph") return { text: `\n\n**${value()}** `, end: first.end };
  if (name === "caption") return { text: `\n\n*${value()}*\n\n`, end: first.end };
  if (wrappers[name]) {
    const inner = value();
    return { text: inner ? `${wrappers[name]}${inner}${wrappers[name]}` : "", end: first.end };
  }
  if (unwrapped.has(name)) return { text: convert(first.value), end: first.end };
  if (name === "footnote") return { text: ` (${value()})`, end: first.end };
  if (name === "url") return { text: `[${first.value.trim()}](${first.value.trim()})`, end: first.end };
  if (name === "href" || name === "textcolor" || name === "colorbox") {
    const second = readGroup(text, first.end);
    if (!second) return null;
    const label = convert(second.value).trim();
    return { text: name === "href" ? `[${label}](${first.value.trim()})` : label, end: second.end };
  }
  return null;
}

function tidy(text: string) {
  return text
    .split("\n")
    .map((line) =>
      line
        .replace(/[ \t ]+$/, "")
        .replace(/^[ \t]+(?!(?:[-*]|\d+\.)\s)/, "")
        .replace(/(\S)[ \t]{2,}/g, "$1 "),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function texToMarkdown(source: string) {
  const kept: string[] = [];
  const keep = (text: string) => `\u0002${kept.push(text) - 1}\u0002`;
  let text = source.replace(/\r\n?/g, "\n");

  text = text.replace(/\\begin\{(verbatim\*?|lstlisting|minted)\}(?:\[[^\]]*\])?(?:\{[^{}]*\})?\n?([\s\S]*?)\\end\{\1\}/g, (_, _env: string, code: string) => {
    return `\n\n${keep(`\`\`\`\n${code.replace(/\n$/, "")}\n\`\`\``)}\n\n`;
  });
  text = text.replace(/\\verb\*?([^A-Za-z\s])(.*?)\1/g, (_, _mark: string, code: string) => keep(code.includes("`") ? `\`\` ${code} \`\`` : `\`${code}\``));
  text = text.replace(/^[ \t]*%.*(?:\n|$)/gm, "").replace(/(?<!\\)%.*$/gm, "");

  const defined = takeMacros(text);
  text = expandMacros(defined.text, defined.macros);
  const found = takeTheorems(text);
  text = found.text;

  const title = commandArgument(text, "title");
  const author = commandArgument(text, "author");
  const date = commandArgument(text, "date");
  const begin = text.indexOf("\\begin{document}");
  if (begin >= 0) {
    text = text.slice(begin + "\\begin{document}".length);
    const end = text.indexOf("\\end{document}");
    if (end >= 0) text = text.slice(0, end);
  } else {
    for (const name of ["title", "author", "date"]) text = removeCommand(text, name);
    text = text.replace(/^[ \t]*\\(?:documentclass|usepackage|RequirePackage|geometry|hypersetup)(?![A-Za-z]).*$/gm, "");
  }
  const showTitle = /\\maketitle(?![A-Za-z])/.test(text);

  text = stashMath(text, keep);
  text = convertTables(text);
  text = convertLists(text);
  text = convertQuotes(text);
  text = convertEnvironments(text, found.theorems);
  text = tidy(convert(text));

  const head: string[] = [];
  if (showTitle && title) {
    head.push(`# ${tidy(convert(title)).replace(/\s*\n\s*/g, " ")}`);
    if (author) {
      const names = tidy(convert(removeCommand(author, "thanks").replace(/\s*(?:\\and(?![A-Za-z])|\\\\)\s*/g, ", ")));
      if (names) head.push(names.replace(/\s*\n\s*/g, " "));
    }
    if (date && !/\\today/.test(date) && date.trim()) head.push(tidy(convert(date)));
  }
  const body = [...head, text].filter(Boolean).join("\n\n");
  return `${body.replace(/\u0002(\d+)\u0002/g, (_, index: string) => kept[Number(index)] ?? "").replace(/\u0004/g, "---")}\n`;
}
