export type XmlAttribute = { name: string; prefix: string; local: string; ns: string; value: string };

export type XmlElement = {
  name: string;
  prefix: string;
  local: string;
  ns: string;
  attributes: XmlAttribute[];
  children: XmlNode[];
};

export type XmlNode = XmlElement | string;

export class XmlError extends Error {
  readonly position: number;
  readonly reason: "syntax" | "doctype";

  constructor(message: string, position: number, reason: "syntax" | "doctype" = "syntax") {
    super(`${message} (at ${position})`);
    this.position = position;
    this.reason = reason;
  }
}

const xmlNamespace = "http://www.w3.org/XML/1998/namespace";
const xmlnsNamespace = "http://www.w3.org/2000/xmlns/";
const maxDepth = 512;

const nameStart =
  "A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\u{10000}-\\u{EFFFF}";
const nameRest = `${nameStart}\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040`;
const ncName = `[${nameStart}][${nameRest}]*`;
const qualifiedName = new RegExp(`(?:(${ncName}):)?(${ncName})`, "uy");
const piTarget = new RegExp(`[${nameStart}:][${nameRest}:]*`, "uy");
const invalidCharacter = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/u;
const declaration =
  /^<\?xml\s+version\s*=\s*(["'])1\.[0-9]+\1(?:\s+encoding\s*=\s*(["'])[A-Za-z][A-Za-z0-9._-]*\2)?(?:\s+standalone\s*=\s*(["'])(?:yes|no)\3)?\s*\?>/;
const spaces = /[ \t\n]/;

const predefined: Record<string, string> = { lt: "<", gt: ">", amp: "&", apos: "'", quot: '"' };

function isAllowedCodePoint(code: number) {
  return (
    code === 0x9 ||
    code === 0xa ||
    code === 0xd ||
    (code >= 0x20 && code <= 0xd7ff) ||
    (code >= 0xe000 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0x10ffff)
  );
}

function decodeReferences(raw: string, position: number) {
  if (!raw.includes("&")) return raw;
  let decoded = "";
  let last = 0;
  for (let start = raw.indexOf("&"); start !== -1; start = raw.indexOf("&", last)) {
    decoded += raw.slice(last, start);
    const end = raw.indexOf(";", start);
    if (end === -1) throw new XmlError("Unterminated reference", position + start);
    const name = raw.slice(start + 1, end);
    const known = predefined[name];
    if (known !== undefined) {
      decoded += known;
    } else if (/^#[0-9]+$/.test(name) || /^#x[0-9a-fA-F]+$/.test(name)) {
      const code = name[1] === "x" ? Number.parseInt(name.slice(2), 16) : Number.parseInt(name.slice(1), 10);
      if (!isAllowedCodePoint(code)) throw new XmlError("Reference to a character that is not allowed", position + start);
      decoded += String.fromCodePoint(code);
    } else {
      throw new XmlError(`Unknown entity "${name}"`, position + start);
    }
    last = end + 1;
  }
  return decoded + raw.slice(last);
}

type Frame = { element: XmlElement; scope: Map<string, string>; text: string; start: number };

export function parseXml(source: string): XmlElement {
  const input = source.replace(/\r\n?/g, "\n");
  const bad = invalidCharacter.exec(input);
  if (bad) throw new XmlError("Character not allowed in XML", bad.index);
  let position = input.charCodeAt(0) === 0xfeff ? 1 : 0;
  const rootScope = new Map<string, string>([["xml", xmlNamespace]]);
  const stack: Frame[] = [];
  let root: XmlElement | undefined;

  if (input.startsWith("<?xml", position) && /[\s?]/.test(input[position + 5] ?? "")) {
    const match = declaration.exec(input.slice(position));
    if (!match) throw new XmlError("Malformed XML declaration", position);
    position += match[0].length;
  }

  const flushText = (frame: Frame) => {
    if (frame.text) {
      frame.element.children.push(frame.text);
      frame.text = "";
    }
  };

  const readName = (pattern: RegExp) => {
    pattern.lastIndex = position;
    const match = pattern.exec(input);
    if (!match) throw new XmlError("Expected a name", position);
    position += match[0].length;
    return match;
  };

  const skipSpaces = () => {
    while (position < input.length && spaces.test(input[position])) position += 1;
  };

  while (position < input.length) {
    const top = stack.at(-1);
    const next = input.indexOf("<", position);

    if (next !== position) {
      const end = next === -1 ? input.length : next;
      const raw = input.slice(position, end);
      if (top) {
        if (raw.includes("]]>")) throw new XmlError('"]]>" is not allowed in text', position + raw.indexOf("]]>"));
        top.text += decodeReferences(raw, position);
      } else if (/[^ \t\n]/.test(raw)) {
        throw new XmlError("Text outside the root element", position);
      }
      position = end;
      continue;
    }

    if (input.startsWith("<!--", position)) {
      const end = input.indexOf("-->", position + 4);
      if (end === -1) throw new XmlError("Unterminated comment", position);
      const body = input.slice(position + 4, end);
      if (body.includes("--") || body.endsWith("-")) throw new XmlError('"--" is not allowed in comments', position);
      position = end + 3;
      continue;
    }

    if (input.startsWith("<![CDATA[", position)) {
      if (!top) throw new XmlError("CDATA outside the root element", position);
      const end = input.indexOf("]]>", position + 9);
      if (end === -1) throw new XmlError("Unterminated CDATA section", position);
      top.text += input.slice(position + 9, end);
      position = end + 3;
      continue;
    }

    if (input.startsWith("<!", position)) {
      if (input.startsWith("<!DOCTYPE", position) || input.startsWith("<!ENTITY", position)) {
        throw new XmlError("Document type definitions are not allowed", position, "doctype");
      }
      throw new XmlError("Unexpected markup declaration", position);
    }

    if (input.startsWith("<?", position)) {
      const start = position;
      position += 2;
      const target = readName(piTarget)[0];
      if (target.toLowerCase() === "xml") throw new XmlError("XML declaration in the wrong place", start);
      const end = input.indexOf("?>", position);
      if (end === -1) throw new XmlError("Unterminated processing instruction", start);
      if (end > position && !spaces.test(input[position])) throw new XmlError("Malformed processing instruction", start);
      position = end + 2;
      continue;
    }

    if (input.startsWith("</", position)) {
      const start = position;
      position += 2;
      const match = readName(qualifiedName);
      skipSpaces();
      if (input[position] !== ">") throw new XmlError("Malformed end tag", start);
      position += 1;
      const frame = stack.pop();
      if (!frame || frame.element.name !== match[0]) throw new XmlError(`Unexpected end tag </${match[0]}>`, start);
      flushText(frame);
      continue;
    }

    const start = position;
    position += 1;
    const tag = readName(qualifiedName);
    const raw: { name: string; prefix: string; local: string; value: string }[] = [];
    let selfClosing = false;
    for (;;) {
      const before = position;
      skipSpaces();
      if (input.startsWith("/>", position)) {
        selfClosing = true;
        position += 2;
        break;
      }
      if (input[position] === ">") {
        position += 1;
        break;
      }
      if (position === before) throw new XmlError("Expected a space between attributes", position);
      const attribute = readName(qualifiedName);
      skipSpaces();
      if (input[position] !== "=") throw new XmlError("Expected = after an attribute name", position);
      position += 1;
      skipSpaces();
      const quote = input[position];
      if (quote !== '"' && quote !== "'") throw new XmlError("Attribute values need quotes", position);
      const end = input.indexOf(quote, position + 1);
      if (end === -1) throw new XmlError("Unterminated attribute value", position);
      const value = input.slice(position + 1, end);
      if (value.includes("<")) throw new XmlError('"<" is not allowed in attribute values', position);
      if (raw.some((other) => other.name === attribute[0])) throw new XmlError(`Repeated attribute ${attribute[0]}`, position);
      raw.push({
        name: attribute[0],
        prefix: attribute[1] ?? "",
        local: attribute[2],
        value: decodeReferences(value.replace(/[\t\n]/g, " "), position + 1),
      });
      position = end + 1;
    }

    const parentScope = top?.scope ?? rootScope;
    let scope = parentScope;
    const declare = (prefix: string, uri: string) => {
      if (scope === parentScope) scope = new Map(parentScope);
      scope.set(prefix, uri);
    };
    for (const attribute of raw) {
      if (attribute.prefix === "" && attribute.local === "xmlns") {
        if (attribute.value === xmlNamespace || attribute.value === xmlnsNamespace) {
          throw new XmlError("Reserved namespace used as default", start);
        }
        declare("", attribute.value);
      } else if (attribute.prefix === "xmlns") {
        const bound = attribute.local;
        if (bound === "xmlns") throw new XmlError("The xmlns prefix cannot be declared", start);
        if ((bound === "xml") !== (attribute.value === xmlNamespace)) throw new XmlError("Misused xml prefix", start);
        if (attribute.value === "" || attribute.value === xmlnsNamespace) {
          throw new XmlError(`Invalid namespace for prefix ${bound}`, start);
        }
        declare(bound, attribute.value);
      }
    }

    const resolve = (prefix: string) => {
      const uri = scope.get(prefix);
      if (uri === undefined) throw new XmlError(`Undeclared namespace prefix "${prefix}"`, start);
      return uri;
    };

    const attributes: XmlAttribute[] = [];
    for (const attribute of raw) {
      if (attribute.name === "xmlns" || attribute.prefix === "xmlns") continue;
      const ns = attribute.prefix ? resolve(attribute.prefix) : "";
      if (attribute.prefix && attributes.some((other) => other.ns === ns && other.local === attribute.local)) {
        throw new XmlError(`Repeated attribute ${attribute.name}`, start);
      }
      attributes.push({ ...attribute, ns });
    }

    const element: XmlElement = {
      name: tag[0],
      prefix: tag[1] ?? "",
      local: tag[2],
      ns: tag[1] ? resolve(tag[1]) : (scope.get("") ?? ""),
      attributes,
      children: [],
    };

    if (top) {
      flushText(top);
      top.element.children.push(element);
    } else {
      if (root) throw new XmlError("More than one root element", start);
      root = element;
    }
    if (!selfClosing) {
      if (stack.length >= maxDepth) throw new XmlError("Elements are nested too deeply", start);
      stack.push({ element, scope, text: "", start });
    }
  }

  const open = stack.at(-1);
  if (open) throw new XmlError(`Missing end tag for <${open.element.name}>`, open.start);
  if (!root) throw new XmlError("There is no root element", position);
  return root;
}

export function elementsOf(element: XmlElement | undefined) {
  return element ? element.children.filter((node): node is XmlElement => typeof node !== "string") : [];
}

export function child(element: XmlElement | undefined, ns: string, local: string) {
  if (!element) return undefined;
  for (const node of element.children) {
    if (typeof node !== "string" && node.local === local && node.ns === ns) return node;
  }
  return undefined;
}

export function childrenOf(element: XmlElement | undefined, ns: string, local: string) {
  return elementsOf(element).filter((node) => node.local === local && node.ns === ns);
}

export function textOf(element: XmlElement | undefined) {
  if (!element) return "";
  let text = "";
  for (const node of element.children) if (typeof node === "string") text += node;
  return text.trim();
}

export function attributeOf(element: XmlElement | undefined, local: string, ns = "") {
  return element?.attributes.find((attribute) => attribute.local === local && attribute.ns === ns)?.value;
}

export function descendant(element: XmlElement | undefined, ns: string, local: string): XmlElement | undefined {
  if (!element) return undefined;
  const pending = [...elementsOf(element)].reverse();
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.local === local && node.ns === ns) return node;
    pending.push(...elementsOf(node).reverse());
  }
  return undefined;
}

export function childAt(element: XmlElement | undefined, ns: string, path: string) {
  let current = element;
  for (const local of path.split("/")) {
    current = child(current, ns, local);
    if (!current) return undefined;
  }
  return current;
}

export function childrenAt(element: XmlElement | undefined, ns: string, path: string) {
  let current = element ? [element] : [];
  for (const local of path.split("/")) current = current.flatMap((node) => childrenOf(node, ns, local));
  return current;
}
