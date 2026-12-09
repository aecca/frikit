import { type BcrpPeriod, parseBcrpDate, type SbsTable, sbsTable, sbsUrl } from "./bcrp";
import { handleCfdi } from "./cfdi";
import { withSecurityHeaders } from "./headers";
import { handleUsage, type UsageCache, type UsageDatabase, type Waiter } from "./usage";

interface KVNamespaceLike {
  get(key: string, type: "text"): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface AssetsLike {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  ASSETS: AssetsLike;
  FX_CACHE?: KVNamespaceLike;
  USAGE?: UsageDatabase;
}

type HistoryPoint = {
  date: string;
  rate: number;
  buy?: number;
  sell?: number;
};

type FxHistoryResponse = {
  currency: string;
  source: string;
  updatedAt: string;
  points: HistoryPoint[];
};

type ArgentinaQuote = {
  casa: string;
  nombre: string;
  buy: number;
  sell: number;
  updatedAt: string;
};

type FxLatestResponse = {
  base: "USD";
  updatedAt: string;
  rates: Record<string, number>;
  official: {
    pen?: { buy: number; sell: number; date: string; source: string };
    brl?: { buy: number; sell: number; date: string; source: string };
    cop?: { rate: number; date: string; source: string };
    clp?: { rate: number; date: string; source: string };
    ars?: ArgentinaQuote[];
  };
};

const ALLOWED_HIST = new Set([
  "PEN",
  "MXN",
  "BRL",
  "COP",
  "CLP",
  "ARS",
  "ARS_BLUE",
  "ARS_MEP",
  "EUR",
  "GBP",
  "JPY",
  "CAD",
  "CHF",
  "AUD",
]);

const FRANKFURTER_SET = new Set(["MXN", "EUR", "GBP", "JPY", "CAD", "CHF", "AUD", "BRL"]);

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function daysAgo(days: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}

function brDate(d: Date): string {
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}

function parseBrDate(raw: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw.trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

async function fetchJson<T>(url: string, timeoutMs = 8000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: "application/json", "User-Agent": "frikit-fx/1.0 (+https://frikit.app)" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBcrpHistory(days: number): Promise<FxHistoryResponse> {
  const start = isoDate(daysAgo(days + 10));
  const end = isoDate(new Date());
  const url = `https://estadisticas.bcrp.gob.pe/estadisticas/series/api/PD04637PD-PD04638PD/json/${start}/${end}`;
  const data = await fetchJson<{ periods?: Array<{ name: string; values: string[] }> }>(url);
  const cutoff = isoDate(daysAgo(days));
  const points: HistoryPoint[] = [];
  for (const p of data.periods ?? []) {
    const date = parseBcrpDate(p.name);
    if (!date || date < cutoff) continue;
    const buy = Number(p.values?.[0]);
    const sell = Number(p.values?.[1]);
    if (!Number.isFinite(buy) || !Number.isFinite(sell) || buy <= 0 || sell <= 0) continue;
    points.push({
      date,
      buy: Number(buy.toFixed(4)),
      sell: Number(sell.toFixed(4)),
      rate: Number(((buy + sell) / 2).toFixed(4)),
    });
  }
  points.sort((a, b) => a.date.localeCompare(b.date));
  return {
    currency: "PEN",
    source: "BCRP (Perú · TC Interbancario)",
    updatedAt: points.at(-1)?.date ?? end,
    points,
  };
}

async function fetchSbsTable(): Promise<SbsTable> {
  const data = await fetchJson<{ periods?: BcrpPeriod[] }>(sbsUrl(isoDate(new Date())), 15000);
  const table = sbsTable(data.periods ?? []);
  if (!table) throw new Error("No SBS rates");
  return table;
}

async function fetchBcbHistory(days: number): Promise<FxHistoryResponse> {
  const start = brDate(daysAgo(days + 7));
  const end = brDate(new Date());
  const [sellRows, buyRows] = await Promise.all([
    fetchJson<Array<{ data: string; valor: string }>>(
      `https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json&dataInicial=${start}&dataFinal=${end}`,
    ),
    fetchJson<Array<{ data: string; valor: string }>>(
      `https://api.bcb.gov.br/dados/serie/bcdata.sgs.10813/dados?formato=json&dataInicial=${start}&dataFinal=${end}`,
    ).catch(() => [] as Array<{ data: string; valor: string }>),
  ]);
  const buyMap = new Map<string, number>();
  for (const row of buyRows) {
    const date = parseBrDate(row.data);
    const val = Number(row.valor);
    if (date && Number.isFinite(val) && val > 0) buyMap.set(date, val);
  }
  const cutoff = isoDate(daysAgo(days));
  const points: HistoryPoint[] = [];
  for (const row of sellRows) {
    const date = parseBrDate(row.data);
    const sell = Number(row.valor);
    if (!date || date < cutoff || !Number.isFinite(sell) || sell <= 0) continue;
    const buy = buyMap.get(date);
    points.push({
      date,
      sell: Number(sell.toFixed(4)),
      ...(buy ? { buy: Number(buy.toFixed(4)) } : {}),
      rate: Number((buy ? (buy + sell) / 2 : sell).toFixed(4)),
    });
  }
  points.sort((a, b) => a.date.localeCompare(b.date));
  return {
    currency: "BRL",
    source: "Banco Central do Brasil (PTAX)",
    updatedAt: points.at(-1)?.date ?? isoDate(new Date()),
    points,
  };
}

async function fetchColombiaHistory(days: number): Promise<FxHistoryResponse> {
  const limit = Math.min(450, Math.max(40, days + 20));
  const rows = await fetchJson<Array<{ valor: string; vigenciadesde: string }>>(
    `https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=${limit}&$order=vigenciadesde%20DESC`,
  );
  const cutoff = isoDate(daysAgo(days));
  const byDate = new Map<string, number>();
  for (const row of rows) {
    const date = row.vigenciadesde?.slice(0, 10);
    const rate = Number(row.valor);
    if (!date || date < cutoff || !Number.isFinite(rate) || rate <= 0) continue;
    if (!byDate.has(date)) byDate.set(date, Number(rate.toFixed(2)));
  }
  const points: HistoryPoint[] = [...byDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, rate]) => ({ date, rate }));
  return {
    currency: "COP",
    source: "Superfinanciera / datos.gov.co (TRM)",
    updatedAt: points.at(-1)?.date ?? isoDate(new Date()),
    points,
  };
}

async function fetchChileHistory(days: number): Promise<FxHistoryResponse> {
  const now = new Date();
  const thisYear = now.getUTCFullYear();
  const prevYear = daysAgo(days).getUTCFullYear();
  const years = prevYear < thisYear ? [prevYear, thisYear] : [thisYear];
  const results = await Promise.all(
    years.map((y) => fetchJson<{ serie?: Array<{ fecha: string; valor: number }> }>(`https://mindicador.cl/api/dolar/${y}`)),
  );
  const cutoff = isoDate(daysAgo(days));
  const byDate = new Map<string, number>();
  for (const res of results) {
    for (const item of res.serie ?? []) {
      const date = item.fecha?.slice(0, 10);
      if (!date || date < cutoff || !Number.isFinite(item.valor) || item.valor <= 0) continue;
      byDate.set(date, Number(item.valor.toFixed(2)));
    }
  }
  const points: HistoryPoint[] = [...byDate.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, rate]) => ({ date, rate }));
  return {
    currency: "CLP",
    source: "Banco Central de Chile / mindicador.cl",
    updatedAt: points.at(-1)?.date ?? isoDate(now),
    points,
  };
}

async function fetchArgentinaHistory(kind: "oficial" | "blue" | "bolsa", days: number): Promise<FxHistoryResponse> {
  const rows = await fetchJson<Array<{ fecha: string; compra?: number; venta?: number }>>(
    `https://api.argentinadatos.com/v1/cotizaciones/dolares/${kind}`,
  );
  const cutoff = isoDate(daysAgo(days));
  const points: HistoryPoint[] = [];
  for (const row of rows) {
    if (!row.fecha || row.fecha < cutoff) continue;
    const buy = Number(row.compra);
    const sell = Number(row.venta);
    if (!Number.isFinite(sell) || sell <= 0) continue;
    points.push({
      date: row.fecha,
      ...(Number.isFinite(buy) && buy > 0 ? { buy: Number(buy.toFixed(2)) } : {}),
      sell: Number(sell.toFixed(2)),
      rate: Number(sell.toFixed(2)),
    });
  }
  points.sort((a, b) => a.date.localeCompare(b.date));
  const label = kind === "blue" ? "Dólar Blue" : kind === "bolsa" ? "Dólar MEP" : "Dólar Oficial";
  const currency = kind === "blue" ? "ARS_BLUE" : kind === "bolsa" ? "ARS_MEP" : "ARS";
  return {
    currency,
    source: `ArgentinaDatos (${label})`,
    updatedAt: points.at(-1)?.date ?? isoDate(new Date()),
    points,
  };
}

async function fetchFrankfurterHistory(currency: string, days: number): Promise<FxHistoryResponse> {
  const start = isoDate(daysAgo(days));
  const data = await fetchJson<{ rates?: Record<string, Record<string, number>> }>(
    `https://api.frankfurter.dev/v1/${start}..?base=USD&symbols=${currency}`,
  );
  const points: HistoryPoint[] = Object.entries(data.rates ?? {})
    .map(([date, map]) => ({ date, rate: Number(map[currency]) }))
    .filter((p) => Number.isFinite(p.rate) && p.rate > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    currency,
    source: "BCE / Frankfurter",
    updatedAt: points.at(-1)?.date ?? isoDate(new Date()),
    points,
  };
}

async function fetchHistory(currency: string, days: number): Promise<FxHistoryResponse> {
  if (currency === "PEN") return fetchBcrpHistory(days);
  if (currency === "BRL") {
    try {
      const bcb = await fetchBcbHistory(days);
      if (bcb.points.length > 0) return bcb;
    } catch {
      // Fallback to ECB/Frankfurter for BRL if BCB is slow
    }
    return fetchFrankfurterHistory("BRL", days);
  }
  if (currency === "COP") return fetchColombiaHistory(days);
  if (currency === "CLP") return fetchChileHistory(days);
  if (currency === "ARS") return fetchArgentinaHistory("oficial", days);
  if (currency === "ARS_BLUE") return fetchArgentinaHistory("blue", days);
  if (currency === "ARS_MEP") return fetchArgentinaHistory("bolsa", days);
  if (FRANKFURTER_SET.has(currency)) return fetchFrankfurterHistory(currency, days);
  throw new Error(`Unsupported currency: ${currency}`);
}

async function fetchLatest(): Promise<FxLatestResponse> {
  const [world, penHist, brlHist, copHist, clpHist, arsList] = await Promise.allSettled([
    fetchJson<{ time_last_update_utc?: string; rates?: Record<string, number> }>("https://open.er-api.com/v6/latest/USD"),
    fetchBcrpHistory(14),
    fetchBcbHistory(14),
    fetchColombiaHistory(10),
    fetchChileHistory(14),
    fetchJson<Array<{ casa: string; nombre: string; compra: number; venta: number; fechaActualizacion: string }>>(
      "https://dolarapi.com/v1/dolares",
    ),
  ]);

  const rates: Record<string, number> = world.status === "fulfilled" && world.value.rates ? { ...world.value.rates } : { USD: 1 };
  const official: FxLatestResponse["official"] = {};

  if (penHist.status === "fulfilled" && penHist.value.points.length > 0) {
    const last = penHist.value.points.at(-1)!;
    official.pen = {
      buy: last.buy ?? last.rate,
      sell: last.sell ?? last.rate,
      date: last.date,
      source: penHist.value.source,
    };
    rates.PEN = last.rate;
  }
  if (brlHist.status === "fulfilled" && brlHist.value.points.length > 0) {
    const last = brlHist.value.points.at(-1)!;
    official.brl = {
      buy: last.buy ?? last.rate,
      sell: last.sell ?? last.rate,
      date: last.date,
      source: brlHist.value.source,
    };
    rates.BRL = last.rate;
  }
  if (copHist.status === "fulfilled" && copHist.value.points.length > 0) {
    const last = copHist.value.points.at(-1)!;
    official.cop = { rate: last.rate, date: last.date, source: copHist.value.source };
    rates.COP = last.rate;
  }
  if (clpHist.status === "fulfilled" && clpHist.value.points.length > 0) {
    const last = clpHist.value.points.at(-1)!;
    official.clp = { rate: last.rate, date: last.date, source: clpHist.value.source };
    rates.CLP = last.rate;
  }
  if (arsList.status === "fulfilled" && Array.isArray(arsList.value)) {
    const wanted = new Set(["oficial", "blue", "bolsa", "contadoconliqui", "tarjeta"]);
    official.ars = arsList.value
      .filter((q) => wanted.has(q.casa) && Number.isFinite(q.venta) && q.venta > 0)
      .map((q) => ({
        casa: q.casa,
        nombre: q.nombre,
        buy: Number(q.compra) || Number(q.venta),
        sell: Number(q.venta),
        updatedAt: q.fechaActualizacion ?? "",
      }));
    const oficialArs = official.ars.find((q) => q.casa === "oficial");
    if (oficialArs) rates.ARS = oficialArs.sell;
  }

  return {
    base: "USD",
    updatedAt:
      world.status === "fulfilled" && world.value.time_last_update_utc
        ? new Date(world.value.time_last_update_utc).toISOString()
        : new Date().toISOString(),
    rates,
    official,
  };
}

function jsonResponse(body: string, maxAgeSeconds: number, cacheStatus: string): Response {
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${maxAgeSeconds}, stale-while-revalidate=${maxAgeSeconds * 2}`,
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
      "X-FX-Cache": cacheStatus,
    },
  });
}

async function handleFx(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(JSON.stringify({ error: "Method not allowed (read-only endpoint)" }), {
      status: 405,
      headers: {
        Allow: "GET, HEAD",
        "Content-Type": "application/json; charset=utf-8",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  }

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") ?? "latest";

  if (mode === "history") {
    const currency = (url.searchParams.get("currency") ?? "PEN").toUpperCase();
    if (!ALLOWED_HIST.has(currency)) {
      return new Response(JSON.stringify({ error: "Unsupported currency" }), {
        status: 400,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cross-Origin-Resource-Policy": "same-origin" },
      });
    }
    const rawDays = Number(url.searchParams.get("days") ?? "90");
    const days = rawDays <= 7 ? 7 : rawDays <= 30 ? 30 : rawDays <= 90 ? 90 : 365;
    const kvKey = `fx:hist:v1:${currency}:${days}`;

    if (env.FX_CACHE) {
      const cached = await env.FX_CACHE.get(kvKey, "text");
      if (cached) return jsonResponse(cached, 3600, "KV-HIT");
    }
    try {
      const payload = await fetchHistory(currency, days);
      const serialized = JSON.stringify(payload);
      if (env.FX_CACHE && payload.points.length > 0) {
        await env.FX_CACHE.put(kvKey, serialized, { expirationTtl: 14400 });
      }
      return jsonResponse(serialized, 3600, "MISS");
    } catch {
      return new Response(JSON.stringify({ error: "Upstream central bank feed temporarily unavailable" }), {
        status: 502,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cross-Origin-Resource-Policy": "same-origin" },
      });
    }
  }

  if (mode === "sbs") {
    const kvKey = "fx:sbs:v1";
    if (env.FX_CACHE) {
      const cached = await env.FX_CACHE.get(kvKey, "text");
      if (cached) return jsonResponse(cached, 3600, "KV-HIT");
    }
    try {
      const serialized = JSON.stringify(await fetchSbsTable());
      if (env.FX_CACHE) await env.FX_CACHE.put(kvKey, serialized, { expirationTtl: 14400 });
      return jsonResponse(serialized, 3600, "MISS");
    } catch {
      return new Response(JSON.stringify({ error: "Upstream central bank feed temporarily unavailable" }), {
        status: 502,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cross-Origin-Resource-Policy": "same-origin" },
      });
    }
  }

  // Default: latest rates + official LATAM quotes
  const kvKey = "fx:latest:v1";
  if (env.FX_CACHE) {
    const cached = await env.FX_CACHE.get(kvKey, "text");
    if (cached) return jsonResponse(cached, 1800, "KV-HIT");
  }
  try {
    const payload = await fetchLatest();
    const serialized = JSON.stringify(payload);
    if (env.FX_CACHE && Object.keys(payload.rates).length > 5) {
      await env.FX_CACHE.put(kvKey, serialized, { expirationTtl: 3600 });
    }
    return jsonResponse(serialized, 1800, "MISS");
  } catch {
    return new Response(JSON.stringify({ error: "FX feeds temporarily unavailable" }), {
      status: 502,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cross-Origin-Resource-Policy": "same-origin" },
    });
  }
}

function isPublicHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || !host.includes(".")) return false;
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) return false;
  // Block IPv4 private / loopback / link-local / CGNAT
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
  }
  // Block IPv6 private / loopback / link-local
  if (host.includes(":")) {
    if (host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80")) return false;
  }
  return true;
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function extractMeta(html: string): {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  ogSiteName: string;
  twitterCard: string;
} {
  const head = html.slice(0, 128_000);
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, " ").trim()) : "";

  const metaTags = [...head.matchAll(/<meta\s+([^>]+)>/gi)];
  const findMeta = (keys: string[]): string => {
    for (const tag of metaTags) {
      const attrs = tag[1];
      const nameMatch = /(?:name|property)\s*=\s*["']([^"']+)["']/i.exec(attrs);
      if (!nameMatch) continue;
      if (!keys.includes(nameMatch[1].toLowerCase())) continue;
      const contentMatch = /content\s*=\s*["']([^"']*)["']/i.exec(attrs);
      if (contentMatch) return decodeHtmlEntities(contentMatch[1].trim());
    }
    return "";
  };

  let canonical = "";
  for (const link of head.matchAll(/<link\s+([^>]+)>/gi)) {
    const attrs = link[1];
    if (/rel\s*=\s*["'][^"']*canonical[^"']*["']/i.test(attrs)) {
      const hrefMatch = /href\s*=\s*["']([^"']+)["']/i.exec(attrs);
      if (hrefMatch) {
        canonical = decodeHtmlEntities(hrefMatch[1].trim());
        break;
      }
    }
  }

  return {
    title,
    description: findMeta(["description"]),
    canonical,
    robots: findMeta(["robots"]),
    ogTitle: findMeta(["og:title"]),
    ogDescription: findMeta(["og:description"]),
    ogImage: findMeta(["og:image"]),
    ogSiteName: findMeta(["og:site_name"]),
    twitterCard: findMeta(["twitter:card"]),
  };
}

async function queryDoh(name: string, type: string): Promise<string[]> {
  try {
    const data = await fetchJson<{ Answer?: Array<{ data: string }> }>(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`,
      5000,
    );
    return (data.Answer ?? []).map((a) => String(a.data ?? "").replace(/^"|"$/g, "")).filter(Boolean);
  } catch {
    return [];
  }
}

async function handleInspect(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(JSON.stringify({ error: "Method not allowed (read-only endpoint)" }), {
      status: 405,
      headers: { Allow: "GET, HEAD", "Content-Type": "application/json; charset=utf-8", "Cross-Origin-Resource-Policy": "same-origin" },
    });
  }

  const reqUrl = new URL(request.url);
  const rawTarget = (reqUrl.searchParams.get("url") ?? "").trim();
  if (!rawTarget || rawTarget.length > 500) {
    return new Response(JSON.stringify({ error: "Missing or invalid url parameter" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cross-Origin-Resource-Policy": "same-origin" },
    });
  }

  let target: URL;
  try {
    target = new URL(/^https?:\/\//i.test(rawTarget) ? rawTarget : `https://${rawTarget}`);
  } catch {
    return new Response(JSON.stringify({ error: "Invalid URL" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cross-Origin-Resource-Policy": "same-origin" },
    });
  }

  if ((target.protocol !== "https:" && target.protocol !== "http:") || !isPublicHost(target.hostname)) {
    return new Response(JSON.stringify({ error: "Only public HTTP/HTTPS hosts are allowed" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cross-Origin-Resource-Policy": "same-origin" },
    });
  }

  const normalizedKey = `inspect:v1:${target.origin}${target.pathname}`.toLowerCase();
  if (env.FX_CACHE) {
    const cached = await env.FX_CACHE.get(normalizedKey, "text");
    if (cached) return jsonResponse(cached, 900, "KV-HIT");
  }

  const startMs = Date.now();
  const hops: Array<{ url: string; status: number }> = [];
  let currentUrl = target.toString();
  let finalRes: Response | null = null;

  try {
    for (let i = 0; i < 5; i += 1) {
      const checkUrl = new URL(currentUrl);
      if (!isPublicHost(checkUrl.hostname)) break;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7000);
      const res = await fetch(currentUrl, {
        redirect: "manual",
        signal: ctrl.signal,
        headers: {
          "User-Agent": "frikit-inspector/1.0 (+https://frikit.app)",
          Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
        },
      }).finally(() => clearTimeout(timer));

      hops.push({ url: currentUrl, status: res.status });
      const loc = res.headers.get("location");
      if (loc && res.status >= 300 && res.status < 400) {
        currentUrl = new URL(loc, currentUrl).toString();
        continue;
      }
      finalRes = res;
      break;
    }

    const durationMs = Date.now() - startMs;
    const finalHost = new URL(currentUrl).hostname;
    const apex = finalHost.replace(/^www\./i, "");

    const [htmlText, dnsA, dnsAAAA, dnsMX, dnsNS, dnsTXT, dnsDmarc] = await Promise.all([
      finalRes && (finalRes.headers.get("content-type") ?? "").toLowerCase().includes("html")
        ? finalRes.text().then((s) => s.slice(0, 128_000)).catch(() => "")
        : Promise.resolve(""),
      queryDoh(finalHost, "A"),
      queryDoh(finalHost, "AAAA"),
      queryDoh(apex, "MX"),
      queryDoh(apex, "NS"),
      queryDoh(apex, "TXT"),
      queryDoh(`_dmarc.${apex}`, "TXT"),
    ]);

    const headerNames = [
      "strict-transport-security",
      "content-security-policy",
      "x-frame-options",
      "x-content-type-options",
      "referrer-policy",
      "permissions-policy",
      "cross-origin-opener-policy",
      "cross-origin-embedder-policy",
      "server",
      "content-type",
      "cache-control",
    ];
    const headers: Record<string, string | null> = {};
    for (const h of headerNames) headers[h] = finalRes?.headers.get(h) ?? null;

    const payload = {
      requestedUrl: target.toString(),
      finalUrl: currentUrl,
      host: finalHost,
      https: currentUrl.startsWith("https://"),
      status: finalRes?.status ?? 0,
      durationMs,
      hops,
      headers,
      seo: extractMeta(htmlText),
      dns: {
        A: dnsA,
        AAAA: dnsAAAA,
        MX: dnsMX,
        NS: dnsNS,
        TXT: dnsTXT,
        DMARC: dnsDmarc,
        hasSpf: dnsTXT.some((t) => /v=spf1/i.test(t)),
        hasDmarc: dnsDmarc.some((t) => /v=DMARC1/i.test(t)),
      },
      checkedAt: new Date().toISOString(),
    };

    const serialized = JSON.stringify(payload);
    if (env.FX_CACHE) {
      await env.FX_CACHE.put(normalizedKey, serialized, { expirationTtl: 1800 });
    }
    return jsonResponse(serialized, 900, "MISS");
  } catch {
    return new Response(JSON.stringify({ error: "Could not reach target host" }), {
      status: 502,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cross-Origin-Resource-Policy": "same-origin" },
    });
  }
}

function edgeCache() {
  return (globalThis as { caches?: { default?: UsageCache } }).caches?.default;
}

export default {
  async fetch(request: Request, env: Env, context: Waiter): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/uso") {
      return withSecurityHeaders(await handleUsage(request, env.USAGE, context, new Date(), edgeCache()));
    }
    if (url.pathname === "/api/fx") {
      return withSecurityHeaders(await handleFx(request, env));
    }
    if (url.pathname === "/api/inspect") {
      return withSecurityHeaders(await handleInspect(request, env));
    }
    if (url.pathname === "/api/cfdi") {
      return withSecurityHeaders(await handleCfdi(request));
    }
    return env.ASSETS.fetch(request);
  },
};
