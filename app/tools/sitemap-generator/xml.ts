export type XmlNode = { name: string; attributes: Record<string, string>; children: XmlNode[]; text: string; line: number };

export type XmlProblem = "ampersand" | "lessThan" | "tag" | "attribute" | "mismatch" | "unclosed" | "comment" | "cdata" | "textOutside" | "afterRoot" | "noRoot";

export type XmlFailure = { problem: XmlProblem; line: number; column: number; name?: string; expected?: string };

export type XmlRead = { root: XmlNode } | { failure: XmlFailure };

const reference = /&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);/y;
const startName = /<([A-Za-z_][\w.:-]*)/y;
const endTag = /<\/([A-Za-z_][\w.:-]*)\s*>/y;
const attribute = /\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
const tagEnd = /\s*(\/?)>/y;
const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

class Reader {
  private readonly breaks: number[] = [];

  constructor(readonly text: string) {
    for (let index = text.indexOf("\n"); index !== -1; index = text.indexOf("\n", index + 1)) this.breaks.push(index);
  }

  line(index: number) {
    let low = 0;
    let high = this.breaks.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.breaks[middle] < index) low = middle + 1;
      else high = middle;
    }
    return low + 1;
  }

  failure(problem: XmlProblem, index: number, details: { name?: string; expected?: string } = {}): XmlFailure {
    const line = this.line(index);
    const column = index - (line > 1 ? this.breaks[line - 2] : -1);
    return { problem, line, column, ...details };
  }
}

function decode(raw: string) {
  return raw.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);/g, (_, name: string) => {
    if (name[0] !== "#") return named[name];
    const code = name[1] === "x" ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });
}

function badReference(raw: string) {
  for (let index = raw.indexOf("&"); index !== -1; index = raw.indexOf("&", index + 1)) {
    reference.lastIndex = index;
    if (!reference.test(raw)) return index;
  }
  return -1;
}

type State = { reader: Reader; at: number; stack: XmlNode[]; starts: number[]; root: XmlNode | null };

function readText(state: State): XmlFailure | null {
  const { reader, stack } = state;
  const next = reader.text.indexOf("<", state.at);
  const end = next === -1 ? reader.text.length : next;
  const raw = reader.text.slice(state.at, end);
  const top = stack.at(-1);
  if (!top) {
    const visible = raw.search(/\S/);
    if (visible !== -1) return reader.failure(state.root ? "afterRoot" : "textOutside", state.at + visible);
  } else {
    const bad = badReference(raw);
    if (bad !== -1) return reader.failure("ampersand", state.at + bad);
    top.text += decode(raw);
  }
  state.at = end;
  return null;
}

function skipPast(state: State, close: string, problem: XmlProblem) {
  const end = state.reader.text.indexOf(close, state.at);
  if (end === -1) return state.reader.failure(problem, state.at);
  state.at = end + close.length;
  return null;
}

function readCdata(state: State) {
  const top = state.stack.at(-1);
  if (!top) return state.reader.failure("textOutside", state.at);
  const end = state.reader.text.indexOf("]]>", state.at);
  if (end === -1) return state.reader.failure("cdata", state.at);
  top.text += state.reader.text.slice(state.at + 9, end);
  state.at = end + 3;
  return null;
}

function readEnd(state: State) {
  const { reader, stack } = state;
  endTag.lastIndex = state.at;
  const match = endTag.exec(reader.text);
  if (!match) return reader.failure("tag", state.at);
  const top = stack.pop();
  state.starts.pop();
  if (!top || top.name !== match[1]) return reader.failure("mismatch", state.at, { name: match[1], expected: top?.name });
  if (stack.length === 0) state.root = top;
  state.at = endTag.lastIndex;
  return null;
}

function readAttributes(state: State, node: XmlNode): { closed: boolean } | XmlFailure {
  const { reader } = state;
  for (;;) {
    tagEnd.lastIndex = state.at;
    const end = tagEnd.exec(reader.text);
    if (end) {
      state.at = tagEnd.lastIndex;
      return { closed: end[1] === "/" };
    }
    attribute.lastIndex = state.at;
    const match = attribute.exec(reader.text);
    if (!match) return reader.failure("attribute", state.at, { name: node.name });
    const value = match[2] ?? match[3];
    const bad = badReference(value);
    if (bad !== -1) return reader.failure("ampersand", state.at + match[0].indexOf(value) + bad);
    node.attributes[match[1]] = decode(value);
    state.at = attribute.lastIndex;
  }
}

function readStart(state: State) {
  const { reader, stack } = state;
  startName.lastIndex = state.at;
  const match = startName.exec(reader.text);
  if (!match) return reader.failure("lessThan", state.at);
  if (state.root && stack.length === 0) return reader.failure("afterRoot", state.at);
  const start = state.at;
  const node: XmlNode = { name: match[1], attributes: {}, children: [], text: "", line: reader.line(start) };
  state.at = startName.lastIndex;
  const attributes = readAttributes(state, node);
  if ("problem" in attributes) return attributes;
  const parent = stack.at(-1);
  if (parent) parent.children.push(node);
  if (!attributes.closed) {
    stack.push(node);
    state.starts.push(start);
  } else if (!parent) state.root = node;
  return null;
}

function readMarkup(state: State) {
  const text = state.reader.text;
  if (text.startsWith("<!--", state.at)) return skipPast(state, "-->", "comment");
  if (text.startsWith("<![CDATA[", state.at)) return readCdata(state);
  if (text.startsWith("<!", state.at) || text.startsWith("<?", state.at)) return skipPast(state, ">", "tag");
  if (text.startsWith("</", state.at)) return readEnd(state);
  return readStart(state);
}

export function readXml(text: string): XmlRead {
  const state: State = { reader: new Reader(text), at: text.charCodeAt(0) === 0xfeff ? 1 : 0, stack: [], starts: [], root: null };
  while (state.at < text.length) {
    const failure = text[state.at] === "<" ? readMarkup(state) : readText(state);
    if (failure) return { failure };
  }
  const open = state.stack.at(-1);
  if (open) return { failure: state.reader.failure("unclosed", state.starts.at(-1) ?? 0, { name: open.name }) };
  if (!state.root) return { failure: state.reader.failure("noRoot", 0) };
  return { root: state.root };
}

export function localName(name: string) {
  return name.slice(name.indexOf(":") + 1);
}

export function childText(node: XmlNode, name: string) {
  const child = node.children.find((item) => item.name === name);
  return child ? child.text.trim() : null;
}
