export type Code = { format: string; linear: boolean; text: string };

export type Content =
  | { kind: "link"; url: string; host: string }
  | { kind: "wifi"; ssid: string; security: string | null; password: string; hidden: boolean }
  | { kind: "contact"; name: string; organization: string; phones: string[]; emails: string[] }
  | { kind: "text"; text: string };

type Field = [key: string, raw: string];

function splitUnescaped(text: string, separator: string) {
  const parts: string[] = [];
  let current = "";
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === "\\" && index + 1 < text.length) {
      current += character + text[index + 1];
      index += 1;
    } else if (character === separator) {
      parts.push(current);
      current = "";
    } else {
      current += character;
    }
  }
  parts.push(current);
  return parts;
}

function unescape(raw: string) {
  const unquoted = raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"') && !raw.endsWith('\\"') ? raw.slice(1, -1) : raw;
  return unquoted.replace(/\\(.)/g, "$1");
}

function readFields(body: string): Field[] {
  return splitUnescaped(body, ";").flatMap((part): Field[] => {
    const colon = part.indexOf(":");
    if (colon <= 0) return [];
    return [[part.slice(0, colon).trim().toUpperCase(), part.slice(colon + 1)]];
  });
}

function valuesOf(fields: Field[], key: string) {
  return fields.filter(([name]) => name === key).map(([, raw]) => unescape(raw).trim());
}

function readLink(text: string): Content | undefined {
  if (!/^https?:\/\/\S+$/i.test(text)) return undefined;
  try {
    const url = new URL(text);
    return url.hostname ? { kind: "link", url: url.href, host: url.hostname } : undefined;
  } catch {
    return undefined;
  }
}

function readWifi(text: string): Content | undefined {
  if (!/^WIFI:/i.test(text)) return undefined;
  const fields = readFields(text.slice(5));
  const [ssid = ""] = valuesOf(fields, "S");
  if (!ssid) return undefined;
  const [password = ""] = valuesOf(fields, "P");
  const [type = ""] = valuesOf(fields, "T").map((value) => value.toUpperCase());
  const security = type === "NOPASS" || (!type && !password) ? null : type || "WPA";
  const [hidden = ""] = valuesOf(fields, "H");
  return { kind: "wifi", ssid, security, password: security ? password : "", hidden: hidden.toLowerCase() === "true" };
}

function contact(name: string, organization: string, phones: string[], emails: string[]): Content | undefined {
  const kept = { phones: phones.filter(Boolean), emails: emails.filter(Boolean) };
  if (!name && !organization && kept.phones.length === 0 && kept.emails.length === 0) return undefined;
  return { kind: "contact", name, organization, ...kept };
}

function readMeCard(text: string): Content | undefined {
  if (!/^MECARD:/i.test(text)) return undefined;
  const fields = readFields(text.slice(7));
  const [raw = ""] = fields.filter(([key]) => key === "N").map(([, value]) => value);
  const parts = splitUnescaped(raw, ",").map((part) => unescape(part).trim());
  const name = parts.length === 2 && parts[0] && parts[1] ? `${parts[1]} ${parts[0]}` : parts.filter(Boolean).join(" ");
  const [organization = ""] = valuesOf(fields, "ORG");
  return contact(name, organization, valuesOf(fields, "TEL"), valuesOf(fields, "EMAIL"));
}

function unescapeVCard(value: string) {
  return value.replace(/\\(.)/g, (_, character: string) => (character === "n" || character === "N" ? "\n" : character));
}

function decodeQuotedPrintable(value: string, charset: string) {
  const bytes: number[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const hex = value.slice(index + 1, index + 3);
    if (value[index] === "=" && /^[0-9A-Fa-f]{2}$/.test(hex)) {
      bytes.push(Number.parseInt(hex, 16));
      index += 2;
    } else {
      bytes.push(...new TextEncoder().encode(value[index]));
    }
  }
  try {
    return new TextDecoder(charset).decode(new Uint8Array(bytes));
  } catch {
    return new TextDecoder().decode(new Uint8Array(bytes));
  }
}

type Property = { name: string; params: string[]; value: string };

function vCardProperties(text: string): Property[] {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const properties: Property[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    let line = lines[index];
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const [head, ...params] = line.slice(0, colon).split(";");
    const upper = params.map((param) => param.toUpperCase());
    const quoted = upper.includes("ENCODING=QUOTED-PRINTABLE") || upper.includes("QUOTED-PRINTABLE");
    while (quoted && line.endsWith("=") && index + 1 < lines.length) {
      index += 1;
      line = line.slice(0, -1) + lines[index];
    }
    const name = head.slice(head.lastIndexOf(".") + 1).toUpperCase();
    const raw = line.slice(colon + 1);
    const charset = upper.find((param) => param.startsWith("CHARSET="))?.slice(8) ?? "utf-8";
    properties.push({ name, params: upper, value: quoted ? decodeQuotedPrintable(raw, charset) : raw });
  }
  return properties;
}

function readVCard(text: string): Content | undefined {
  if (!/^BEGIN:VCARD/i.test(text)) return undefined;
  const properties = vCardProperties(text);
  const first = (name: string) => properties.find((property) => property.name === name)?.value;
  const all = (name: string) => properties.filter((property) => property.name === name).map((property) => property.value);
  const formatted = unescapeVCard(first("FN") ?? "").trim();
  const [family = "", given = "", additional = "", prefix = "", suffix = ""] = splitUnescaped(first("N") ?? "", ";").map(
    (part) => unescapeVCard(part).trim(),
  );
  const name = formatted || [prefix, given, additional, family, suffix].filter(Boolean).join(" ");
  const [organization = ""] = splitUnescaped(first("ORG") ?? "", ";").map((part) => unescapeVCard(part).trim());
  const phones = all("TEL").map((value) => unescapeVCard(value).replace(/^tel:/i, "").trim());
  const emails = all("EMAIL").map((value) => unescapeVCard(value).replace(/^mailto:/i, "").trim());
  return contact(name, organization, phones, emails);
}

export function readContent(text: string): Content {
  const trimmed = text.trim();
  return readLink(trimmed) ?? readWifi(trimmed) ?? readVCard(trimmed) ?? readMeCard(trimmed) ?? { kind: "text", text };
}

export function securityLabel(security: string) {
  if (security === "WPA") return "WPA / WPA2 / WPA3";
  if (security === "SAE") return "WPA3";
  return security;
}

const nativeLabels: Record<string, string> = {
  aztec: "Aztec",
  codabar: "Codabar",
  code_128: "Code 128",
  code_39: "Code 39",
  code_93: "Code 93",
  data_matrix: "Data Matrix",
  ean_13: "EAN-13",
  ean_8: "EAN-8",
  itf: "ITF",
  micro_qr_code: "Micro QR Code",
  pdf417: "PDF417",
  qr_code: "QR Code",
  upc_a: "UPC-A",
  upc_e: "UPC-E",
};

const nativeMatrix = new Set(["aztec", "data_matrix", "micro_qr_code", "pdf417", "qr_code"]);

export function nativeCode(format: string, text: string): Code {
  return { format: nativeLabels[format] ?? format, linear: !nativeMatrix.has(format), text };
}

export function isConfirmed(code: Code, previous: Code | undefined) {
  return !code.linear || (previous?.text === code.text && previous.format === code.format);
}

export function uniqueCodes<T extends Code>(codes: T[]) {
  const seen = new Set<string>();
  return codes.filter((code) => {
    const key = `${code.format}\n${code.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export type Placed = Code & { x: number; y: number };

export function inReadingOrder(codes: Placed[]): Code[] {
  return uniqueCodes([...codes].sort((a, b) => a.y - b.y || a.x - b.x)).map(({ format, linear, text }) => ({
    format,
    linear,
    text,
  }));
}
