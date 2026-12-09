export type CfdiQuery = { uuid: string; issuer: string; receiver: string; total: string; seal: string };

type CfdiAnswer = { code: string; state: string; cancellable: string; cancellation: string; efos: string };

export type SatCall = (url: string, init: RequestInit) => Promise<Response>;

type SatTiming = { call: number; batch: number };

export const satService = "https://consultaqr.facturaelectronica.sat.gob.mx/ConsultaCFDIService.svc";
const satAction = "http://tempuri.org/IConsultaCFDIService/Consulta";
const verifyPage = "https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx";

const largestBatch = 50;
const largestBody = 12000;
const largestAnswer = 65536;
const longestValue = 300;
const lanes = 4;
const satTiming: SatTiming = { call: 8000, batch: 20000 };

const rfc = /^[A-Z&Ñ]{3,4}[0-9]{2}(0[1-9]|1[012])(0[1-9]|[12][0-9]|3[01])[A-Z0-9]{2}[0-9A]$/;

const formats: Record<keyof CfdiQuery, RegExp> = {
  uuid: /^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$/,
  issuer: rfc,
  receiver: rfc,
  total: /^(0|[1-9][0-9]{0,17})\.(0|[0-9]{0,5}[1-9])$/,
  seal: /^[A-Za-z0-9+/]{6}([A-Za-z0-9+/]{2}|[A-Za-z0-9+/]=|==)$/,
};

const fieldCount = Object.keys(formats).length;

function isField(key: string): key is keyof CfdiQuery {
  return Object.hasOwn(formats, key);
}

export function readQueries(body: string): CfdiQuery[] | null {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return null;
  }
  if (!Array.isArray(value) || value.length === 0 || value.length > largestBatch) return null;
  const queries: CfdiQuery[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return null;
    const entries = Object.entries(item);
    if (entries.length !== fieldCount) return null;
    for (const [key, text] of entries) {
      if (!isField(key) || typeof text !== "string" || !formats[key].test(text)) return null;
    }
    const { uuid, issuer, receiver, total, seal } = item as CfdiQuery;
    queries.push({ uuid, issuer, receiver, total, seal });
  }
  return queries;
}

function xmlText(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function printedExpression(query: CfdiQuery) {
  return `${verifyPage}?id=${query.uuid}&re=${xmlText(query.issuer)}&rr=${xmlText(query.receiver)}&tt=${query.total}&fe=${query.seal}`;
}

export function consultaEnvelope(expression: string) {
  return `<?xml version="1.0" encoding="UTF-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><c:Consulta xmlns:c="http://tempuri.org/"><c:expresionImpresa>${xmlText(expression)}</c:expresionImpresa></c:Consulta></s:Body></s:Envelope>`;
}

const namedEntities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(text: string) {
  return text.replace(/&(#x[0-9A-Fa-f]{1,6}|#[0-9]{1,7}|[a-z]+);/g, (entity, name: string) => {
    if (!name.startsWith("#")) return namedEntities[name] ?? entity;
    const point = name.startsWith("#x") ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  });
}

function valueOf(result: string, name: string) {
  const element = new RegExp(`<(?:[\\w.-]+:)?${name}(?:\\s[^>]*)?(?:/>|>([^<]*)</(?:[\\w.-]+:)?${name}>)`).exec(result);
  return element ? decodeXml(element[1] ?? "").trim() : "";
}

export function readAcuse(xml: string): CfdiAnswer | null {
  const result = /<(?:[\w.-]+:)?ConsultaResult\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?ConsultaResult>/.exec(xml)?.[1];
  if (result === undefined) return null;
  const answer: CfdiAnswer = {
    code: valueOf(result, "CodigoEstatus"),
    state: valueOf(result, "Estado"),
    cancellable: valueOf(result, "EsCancelable"),
    cancellation: valueOf(result, "EstatusCancelacion"),
    efos: valueOf(result, "ValidacionEFOS"),
  };
  if (!answer.code || Object.values(answer).some((value) => value.length > longestValue)) return null;
  return answer;
}

async function askSat(query: CfdiQuery, call: SatCall, timeout: number): Promise<CfdiAnswer | null> {
  try {
    const response = await call(satService, {
      method: "POST",
      headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: satAction },
      body: consultaEnvelope(printedExpression(query)),
      signal: AbortSignal.timeout(timeout),
    });
    if (!response.ok) return null;
    const xml = await response.text();
    return xml.length > largestAnswer ? null : readAcuse(xml);
  } catch {
    return null;
  }
}

async function askInLanes(queries: CfdiQuery[], call: SatCall, timing: SatTiming) {
  const results: (CfdiAnswer | null)[] = queries.map(() => null);
  const deadline = Date.now() + timing.batch;
  let next = 0;
  const lane = async () => {
    while (next < queries.length && Date.now() < deadline) {
      const index = next++;
      results[index] = await askSat(queries[index], call, timing.call);
    }
  };
  await Promise.all(Array.from({ length: Math.min(lanes, queries.length) }, lane));
  return results;
}

async function bodyWithin(request: Request, limit: number) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return undefined;
    }
    text += decoder.decode(part.value, { stream: true });
  }
  return text + decoder.decode();
}

const satFetch: SatCall = (url, init) => fetch(url, init);

export async function handleCfdi(request: Request, call = satFetch, timing = satTiming) {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return new Response(null, { status: 403 });
  if (!request.headers.get("Content-Type")?.startsWith("application/json")) return new Response(null, { status: 415 });
  if (Number(request.headers.get("Content-Length") ?? 0) > largestBody) return new Response(null, { status: 413 });
  const body = await bodyWithin(request, largestBody);
  if (body === undefined) return new Response(null, { status: 413 });
  const queries = readQueries(body);
  if (!queries) return new Response(null, { status: 400 });
  const results = await askInLanes(queries, call, timing);
  if (results.every((result) => result === null)) return new Response(null, { status: 502, headers: { "Cache-Control": "no-store" } });
  return new Response(JSON.stringify({ results }), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
