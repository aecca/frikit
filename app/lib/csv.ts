export const delimiters = [",", ";", "\t", "|"] as const;

export type Delimiter = (typeof delimiters)[number];

const valueLike = /^[-+]?[\d.,\s/:-]*\d[\d.,\s/:-]*$/;
const preference: Delimiter[] = ["\t", ";", ",", "|"];

export function decodeBytes(bytes: Uint8Array) {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder("utf-8").decode(bytes.subarray(3));
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export function declaredDelimiter(text: string): Delimiter | undefined {
  const line = /^\ufeff?sep=(.)\r?\n/i.exec(text);
  return delimiters.find((delimiter) => delimiter === line?.[1]);
}

export function parseCsv(text: string, delimiter: Delimiter, limit = Infinity) {
  const rows: string[][] = [];
  const separator = delimiter.charCodeAt(0);
  const length = text.length;
  let row: string[] = [];
  let at = text.charCodeAt(0) === 0xfeff ? 1 : 0;

  while (at <= length && rows.length < limit) {
    let value = "";
    if (text.charCodeAt(at) === 34) {
      let from = at + 1;
      for (;;) {
        const quote = text.indexOf('"', from);
        if (quote === -1) {
          value += text.slice(from);
          at = length;
          break;
        }
        if (text.charCodeAt(quote + 1) === 34) {
          value += text.slice(from, quote + 1);
          from = quote + 2;
          continue;
        }
        value += text.slice(from, quote);
        at = quote + 1;
        break;
      }
    }
    let end = at;
    while (end < length) {
      const code = text.charCodeAt(end);
      if (code === separator || code === 10 || code === 13) break;
      end++;
    }
    value += text.slice(at, end);
    at = end;
    row.push(value);
    const code = text.charCodeAt(at);
    if (code === separator) {
      at++;
      continue;
    }
    at += code === 13 && text.charCodeAt(at + 1) === 10 ? 2 : 1;
    if (row.some((cell) => cell !== "")) rows.push(row);
    row = [];
  }
  return rows;
}

export function detectDelimiter(text: string): Delimiter {
  const declared = declaredDelimiter(text);
  if (declared) return declared;
  const sample = text.slice(0, 65536);
  let best: Delimiter = ",";
  let bestScore = 0;
  for (const delimiter of preference) {
    const counts = parseCsv(sample, delimiter, 30).map((row) => row.length);
    if (counts.length > 1 && sample.length < text.length) counts.pop();
    const consistent = counts.every((count) => count === counts[0]);
    const average = counts.reduce((sum, count) => sum + count, 0) / Math.max(1, counts.length);
    const score = average > 1 ? (consistent ? 1000 + counts[0] : average) : 0;
    if (score > bestScore) {
      best = delimiter;
      bestScore = score;
    }
  }
  return best;
}

export function looksLikeHeader(rows: string[][]) {
  if (rows.length < 2) return false;
  const names = rows[0].map((cell) => cell.trim()).filter((cell) => cell !== "");
  return (
    names.length * 2 >= rows[0].length &&
    names.every((name) => !valueLike.test(name)) &&
    new Set(names).size === names.length
  );
}

export function quoteCsv(cell: string, delimiter: Delimiter) {
  return cell.includes(delimiter) || /["\r\n]|^\s|\s$/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

export function writeCsv(rows: string[][], delimiter: Delimiter = ",", bom = false) {
  const body = rows.map((row) => row.map((cell) => quoteCsv(cell, delimiter)).join(delimiter)).join("\r\n");
  return bom ? `\ufeff${body}` : body;
}
