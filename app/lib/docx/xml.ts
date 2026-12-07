export type XmlNode = { name: string; attrs: Record<string, string>; children: XmlNode[]; text: string };

const entities: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

function decode(value: string) {
  if (!value.includes("&")) return value;
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== "#") return entities[code] ?? whole;
    const point = code[1] === "x" || code[1] === "X" ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);
    return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
  });
}

function local(name: string) {
  const colon = name.indexOf(":");
  return colon === -1 ? name : name.slice(colon + 1);
}

function textNode(text: string): XmlNode {
  return { name: "#text", attrs: {}, children: [], text };
}

export function parseXml(source: string): XmlNode {
  const root: XmlNode = { name: "#document", attrs: {}, children: [], text: "" };
  const stack = [root];
  const attribute = /([^\s=/>]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
  let at = 0;
  while (at < source.length) {
    const open = source.indexOf("<", at);
    const parent = stack[stack.length - 1];
    if (open === -1) {
      if (source.slice(at).trim()) parent.children.push(textNode(decode(source.slice(at))));
      break;
    }
    if (open > at) parent.children.push(textNode(decode(source.slice(at, open))));
    if (source.startsWith("<!--", open)) {
      const end = source.indexOf("-->", open + 4);
      at = end === -1 ? source.length : end + 3;
      continue;
    }
    if (source.startsWith("<![CDATA[", open)) {
      const end = source.indexOf("]]>", open + 9);
      parent.children.push(textNode(source.slice(open + 9, end === -1 ? source.length : end)));
      at = end === -1 ? source.length : end + 3;
      continue;
    }
    if (source[open + 1] === "?" || source[open + 1] === "!") {
      const end = source.indexOf(">", open);
      at = end === -1 ? source.length : end + 1;
      continue;
    }
    const end = source.indexOf(">", open);
    if (end === -1) break;
    at = end + 1;
    if (source[open + 1] === "/") {
      const name = local(source.slice(open + 2, end).trim());
      for (let depth = stack.length - 1; depth > 0; depth -= 1) {
        if (stack[depth].name === name) {
          stack.length = depth;
          break;
        }
      }
      continue;
    }
    const closed = source[end - 1] === "/";
    const body = source.slice(open + 1, closed ? end - 1 : end);
    const space = body.search(/\s/);
    const name = local(space === -1 ? body : body.slice(0, space));
    const node: XmlNode = { name, attrs: {}, children: [], text: "" };
    if (space !== -1) {
      for (const match of body.slice(space).matchAll(attribute)) node.attrs[local(match[1])] = decode(match[3] ?? match[4] ?? "");
    }
    parent.children.push(node);
    if (!closed) stack.push(node);
  }
  for (const node of walk(root)) if (node.children.length === 1 && node.children[0].name === "#text") node.text = node.children[0].text;
  return root;
}

function* walk(node: XmlNode): Generator<XmlNode> {
  yield node;
  for (const child of node.children) yield* walk(child);
}

export function child(node: XmlNode | undefined, name: string) {
  return node?.children.find((item) => item.name === name);
}

export function children(node: XmlNode | undefined, name: string) {
  return node ? node.children.filter((item) => item.name === name) : [];
}

export function path(node: XmlNode | undefined, ...names: string[]) {
  let current = node;
  for (const name of names) current = child(current, name);
  return current;
}

export function descendants(node: XmlNode | undefined, name: string): XmlNode[] {
  if (!node) return [];
  const found: XmlNode[] = [];
  for (const item of node.children) {
    if (item.name === name) found.push(item);
    else found.push(...descendants(item, name));
  }
  return found;
}

export function textOf(node: XmlNode): string {
  if (node.name === "#text") return node.text;
  return node.children.map(textOf).join("");
}
