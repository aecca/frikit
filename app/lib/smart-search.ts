import { type FxBoard, sourceNames } from "./fx-client";
import { tryEvaluateMath } from "./math-eval";
import { formatNumber } from "./numbers";
import { normalize } from "./search";
import type { ToolId } from "./types";

export type InstantAnswer = {
  kind: "math" | "percent" | "unit" | "fx" | "color" | "uuid" | "jwt";
  expression: string;
  value: string;
  detail?: string;
  copyValue: string;
  swatch?: string;
  toolId?: ToolId;
};

/** Bounded Damerau-Levenshtein distance (supports adjacent transpositions like `josn` -> `json`). */
export function damerauDistance(a: string, b: string, maxDist = 2): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[m][n];
}

function hexToRgbHsl(hexRaw: string): { hex: string; rgb: string; hsl: string } | null {
  const clean = hexRaw.replace(/^#/, "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
    else if (max === gn) h = ((bn - rn) / d + 2) / 6;
    else h = ((rn - gn) / d + 4) / 6;
  }
  return {
    hex: `#${full.toLowerCase()}`,
    rgb: `rgb(${r}, ${g}, ${b})`,
    hsl: `hsl(${Math.round(h * 360)}°, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`,
  };
}

const UNIT_FACTORS: Record<string, { group: string; toBase: number; label: string }> = {
  km: { group: "len", toBase: 1000, label: "km" },
  kilometro: { group: "len", toBase: 1000, label: "km" },
  kilometros: { group: "len", toBase: 1000, label: "km" },
  m: { group: "len", toBase: 1, label: "m" },
  metro: { group: "len", toBase: 1, label: "m" },
  metros: { group: "len", toBase: 1, label: "m" },
  cm: { group: "len", toBase: 0.01, label: "cm" },
  mm: { group: "len", toBase: 0.001, label: "mm" },
  mi: { group: "len", toBase: 1609.344, label: "mi" },
  milla: { group: "len", toBase: 1609.344, label: "mi" },
  millas: { group: "len", toBase: 1609.344, label: "mi" },
  mile: { group: "len", toBase: 1609.344, label: "mi" },
  miles: { group: "len", toBase: 1609.344, label: "mi" },
  milhas: { group: "len", toBase: 1609.344, label: "mi" },
  ft: { group: "len", toBase: 0.3048, label: "ft" },
  pies: { group: "len", toBase: 0.3048, label: "ft" },
  feet: { group: "len", toBase: 0.3048, label: "ft" },
  in: { group: "len", toBase: 0.0254, label: "in" },
  pulgadas: { group: "len", toBase: 0.0254, label: "in" },
  inches: { group: "len", toBase: 0.0254, label: "in" },
  kg: { group: "mass", toBase: 1000, label: "kg" },
  kilo: { group: "mass", toBase: 1000, label: "kg" },
  kilos: { group: "mass", toBase: 1000, label: "kg" },
  g: { group: "mass", toBase: 1, label: "g" },
  lb: { group: "mass", toBase: 453.59237, label: "lb" },
  lbs: { group: "mass", toBase: 453.59237, label: "lb" },
  libra: { group: "mass", toBase: 453.59237, label: "lb" },
  libras: { group: "mass", toBase: 453.59237, label: "lb" },
  oz: { group: "mass", toBase: 28.349523, label: "oz" },
  l: { group: "vol", toBase: 1000, label: "L" },
  litro: { group: "vol", toBase: 1000, label: "L" },
  litros: { group: "vol", toBase: 1000, label: "L" },
  ml: { group: "vol", toBase: 1, label: "mL" },
  gal: { group: "vol", toBase: 3785.411784, label: "gal" },
  gb: { group: "data", toBase: 1024, label: "GB" },
  mb: { group: "data", toBase: 1, label: "MB" },
  tb: { group: "data", toBase: 1024 * 1024, label: "TB" },
  kb: { group: "data", toBase: 1 / 1024, label: "KB" },
};

const CURRENCY_ALIASES: Record<string, string> = {
  usd: "USD",
  dolar: "USD",
  dolares: "USD",
  dollar: "USD",
  dollars: "USD",
  pen: "PEN",
  sol: "PEN",
  soles: "PEN",
  mxn: "MXN",
  peso: "MXN",
  pesos: "MXN",
  brl: "BRL",
  real: "BRL",
  reales: "BRL",
  reais: "BRL",
  cop: "COP",
  clp: "CLP",
  ars: "ARS",
  eur: "EUR",
  euro: "EUR",
  euros: "EUR",
  gbp: "GBP",
  libra: "GBP",
  libras: "GBP",
  jpy: "JPY",
  yen: "JPY",
  cad: "CAD",
  chf: "CHF",
  uyu: "UYU",
  bob: "BOB",
  dop: "DOP",
};

const FX_QUERY_RE = /^(-?\d+(?:[.,]\d+)?)\s*([a-z]+)\s+(?:a|en|to|in|para|em)\s+([a-z]+)$/i;

export function looksLikeFxQuery(rawQuery: string): boolean {
  const m = FX_QUERY_RE.exec(normalize(rawQuery.trim()));
  return Boolean(m && CURRENCY_ALIASES[m[2]] && CURRENCY_ALIASES[m[3]]);
}

function fxAnswer(value: number, fromCode: string, toCode: string, locale: string, fx: FxBoard): InstantAnswer | null {
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const sources: string[] = [];
  for (const code of [fromCode, toCode]) {
    if (code === "USD") continue;
    const quote = fx.quotes[code];
    if (!quote || quote.source === "saved") return null;
    sources.push(`${sourceNames[quote.source]}, ${day.format(new Date(`${quote.date}T00:00:00Z`))}`);
  }
  const rate = (code: string) => (code === "USD" ? 1 : fx.quotes[code].rate);
  const unit = rate(toCode) / rate(fromCode);
  const out = value * unit;
  return {
    kind: "fx",
    expression: `${formatNumber(value, locale, 2)} ${fromCode} → ${toCode}`,
    value: `${formatNumber(out, locale, 2)} ${toCode}`,
    detail: `1 ${fromCode} = ${formatNumber(unit, locale, 4)} ${toCode} · ${sources.join(" · ")}`,
    copyValue: out.toFixed(2),
    toolId: "currency-converter",
  };
}

/** Evaluates Spotlight-style instant answers directly inside the search bar (100% local + optional live FX). */
export function evaluateInstantAnswer(
  rawQuery: string,
  locale: string,
  fx: FxBoard | null = null,
): InstantAnswer | null {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) return null;

  // 1. HEX color swatch + RGB/HSL
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed)) {
    const c = hexToRgbHsl(trimmed);
    if (c) {
      return {
        kind: "color",
        expression: c.hex.toUpperCase(),
        value: c.rgb,
        detail: c.hsl,
        copyValue: c.rgb,
        swatch: c.hex,
        toolId: "color-converter",
      };
    }
  }

  // 2. Instant UUID
  const norm = normalize(trimmed);
  if (norm === "uuid" || norm === "guid" || norm === "nuevo uuid" || norm === "new uuid") {
    const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "550e8400-e29b-41d4-a716-446655440000";
    return {
      kind: "uuid",
      expression: "UUID v4",
      value: id,
      copyValue: id,
      toolId: "uuid-generator",
    };
  }

  // 3. JWT pasted directly
  if (/^eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*$/.test(trimmed)) {
    try {
      const part = trimmed.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const json = atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), "="));
      const payload = JSON.parse(json) as Record<string, unknown>;
      const summary = Object.entries(payload)
        .slice(0, 3)
        .map(([k, v]) => `${k}: ${String(v)}`)
        .join(" · ");
      return {
        kind: "jwt",
        expression: "JWT Payload",
        value: summary || json.slice(0, 80),
        copyValue: JSON.stringify(payload, null, 2),
        toolId: "jwt-decoder",
      };
    } catch {
      // Ignore malformed JWT
    }
  }

  // 4. Percentage phrases: "18% de 450", "18% of 450", "450 + 18%", "450 - 20%"
  const pctOf = /^(-?\d+(?:[.,]\d+)?)\s*%\s*(?:de|of)\s*(-?\d+(?:[.,]\d+)?)$/i.exec(norm);
  if (pctOf) {
    const p = Number(pctOf[1].replace(",", "."));
    const base = Number(pctOf[2].replace(",", "."));
    const ans = (p / 100) * base;
    if (Number.isFinite(ans)) {
      const formatted = formatNumber(ans, locale, 4);
      return {
        kind: "percent",
        expression: `${p}% × ${base}`,
        value: formatted,
        detail: `+${p}% = ${formatNumber(base + ans, locale, 2)} · −${p}% = ${formatNumber(base - ans, locale, 2)}`,
        copyValue: String(Number(ans.toFixed(6))),
        toolId: "percentage",
      };
    }
  }

  const pctAddSub = /^(-?\d+(?:[.,]\d+)?)\s*([+-])\s*(\d+(?:[.,]\d+)?)\s*%$/.exec(norm);
  if (pctAddSub) {
    const base = Number(pctAddSub[1].replace(",", "."));
    const sign = pctAddSub[2] === "+" ? 1 : -1;
    const p = Number(pctAddSub[3].replace(",", "."));
    const delta = (base * p) / 100;
    const ans = base + sign * delta;
    if (Number.isFinite(ans)) {
      return {
        kind: "percent",
        expression: `${base} ${pctAddSub[2]} ${p}%`,
        value: formatNumber(ans, locale, 4),
        detail: `${p}% = ${formatNumber(delta, locale, 2)}`,
        copyValue: String(Number(ans.toFixed(6))),
        toolId: "percentage",
      };
    }
  }

  // 5. Quick currency conversion: "100 usd a pen", "500 dolares a soles", "2000 pesos a dolares"
  const fxMatch = FX_QUERY_RE.exec(norm);
  if (fxMatch && fx) {
    const val = Number(fxMatch[1].replace(",", "."));
    const fromCode = CURRENCY_ALIASES[fxMatch[2]];
    const toCode = CURRENCY_ALIASES[fxMatch[3]];
    if (fromCode && toCode && fromCode !== toCode && Number.isFinite(val)) {
      const answer = fxAnswer(val, fromCode, toCode, locale, fx);
      if (answer) return answer;
    }
  }

  // 6. Quick unit conversions: "100 km a millas", "72 f a c", "5 kg to lb"
  const unitMatch = /^(-?\d+(?:[.,]\d+)?)\s*([a-z°]+)\s+(?:a|en|to|in|para|em)\s+([a-z°]+)$/i.exec(norm);
  if (unitMatch) {
    const val = Number(unitMatch[1].replace(",", "."));
    const uFrom = unitMatch[2].replace("°", "");
    const uTo = unitMatch[3].replace("°", "");
    if ((uFrom === "c" || uFrom === "celsius") && (uTo === "f" || uTo === "fahrenheit")) {
      const out = (val * 9) / 5 + 32;
      return {
        kind: "unit",
        expression: `${val} °C → °F`,
        value: `${formatNumber(out, locale, 2)} °F`,
        copyValue: String(Number(out.toFixed(4))),
        toolId: "unit-converter",
      };
    }
    if ((uFrom === "f" || uFrom === "fahrenheit") && (uTo === "c" || uTo === "celsius")) {
      const out = ((val - 32) * 5) / 9;
      return {
        kind: "unit",
        expression: `${val} °F → °C`,
        value: `${formatNumber(out, locale, 2)} °C`,
        copyValue: String(Number(out.toFixed(4))),
        toolId: "unit-converter",
      };
    }
    const fMeta = UNIT_FACTORS[uFrom];
    const tMeta = UNIT_FACTORS[uTo];
    if (fMeta && tMeta && fMeta.group === tMeta.group && fMeta.label !== tMeta.label) {
      const out = (val * fMeta.toBase) / tMeta.toBase;
      return {
        kind: "unit",
        expression: `${val} ${fMeta.label} → ${tMeta.label}`,
        value: `${formatNumber(out, locale, 4)} ${tMeta.label}`,
        copyValue: String(Number(out.toFixed(6))),
        toolId: "unit-converter",
      };
    }
  }

  // 6. Direct arithmetic / scientific expression (require at least one operator or math function!)
  const hasMathSignal =
    /[+\-*/^!×÷]/.test(trimmed) ||
    /\b(?:sin|cos|tan|sqrt|cbrt|ln|log|log2|abs|exp)\s*\(/i.test(trimmed);
  if (hasMathSignal && !/[a-z]{5,}\s+[a-z]{3,}/i.test(trimmed)) {
    const normalizedExpr = trimmed.replace(/(\d),(\d{1,2})\b/g, "$1.$2");
    const evaluated = tryEvaluateMath(normalizedExpr);
    if (evaluated !== null) {
      const clean = Number(evaluated.toPrecision(12));
      return {
        kind: "math",
        expression: trimmed,
        value: formatNumber(clean, locale, 6),
        copyValue: String(clean),
        toolId: "scientific-calculator",
      };
    }
  }

  return null;
}

/**
 * Cross-language & domain alias map (banks, currencies, math terms, file extensions, EN/ES/PT bridge)
 * so users find the right tool regardless of UI language or colloquial wording.
 */
const ALIAS_BOOSTS: Array<{ terms: string[]; tools: ToolId[] }> = [
  { terms: ["dolar", "dollar", "usd", "bcrp", "ptax", "trm", "blue", "mep", "ccl", "cambio", "divisa", "moneda", "soles", "pesos", "reales", "forex", "exchange", "currency"], tools: ["currency-converter"] },
  { terms: ["sueldo", "salario", "planilla", "nomina", "liquidacion", "afp", "onp", "isr", "imss", "aguinaldo", "inss", "irrf", "irpf", "iess", "salary", "payroll"], tools: ["salary-calculator"] },
  { terms: ["gratificacion", "gratificaciones", "gratificacao", "bonificacion"], tools: ["gratification-calculator"] },
  { terms: ["cts", "compensacion"], tools: ["cts-calculator"] },
  { terms: ["liquidacion", "liquidacao", "beneficios", "despido", "indemnizacion", "truncas", "trunca"], tools: ["settlement-calculator", "finiquito-calculator"] },
  { terms: ["finiquito", "finiquitos", "antiguedad"], tools: ["finiquito-calculator"] },
  { terms: ["tarjeta", "tarjetas", "minimo", "revolvente"], tools: ["minimum-payment-calculator"] },
  { terms: ["rescisao", "rescisoria", "rescisorias", "verbas", "fgts"], tools: ["termination-calculator"] },
  { terms: ["honorarios", "cuarta", "4ta", "retencion", "retencao", "suspension", "freelancer"], tools: ["fee-receipt-calculator"] },
  { terms: ["cronograma", "vencimiento", "vencimientos", "vencimentos", "pdt", "due"], tools: ["sunat-due-dates"] },
  { terms: ["tramite", "tramites", "requisito", "requisitos", "sunedu", "carne", "condusef", "cancilleria", "ecac", "afip", "migraciones", "extranjeria", "submit"], tools: ["ready-to-submit"] },
  { terms: ["margen", "markup", "equilibrio", "breakeven", "precio", "venta", "comision", "ganancia", "utilidad", "margin"], tools: ["margin-calculator"] },
  { terms: ["cv", "curriculum", "curriculo", "hoja", "vida", "resume", "ats", "empleo", "trabajo"], tools: ["cv-builder"] },
  { terms: ["firma", "assinatura", "signature", "correo", "gmail", "outlook", "utm", "campana", "tracking"], tools: ["email-signature"] },
  { terms: ["dns", "spf", "dmarc", "ssl", "headers", "cabeceras", "redirecciones", "auditoria", "inspector", "inspect", "dominio"], tools: ["site-inspector", "seo-preview"] },
  { terms: ["feriado", "feriados", "festivo", "festivos", "laborable", "laborables", "puente", "feriadao", "holiday", "holidays"], tools: ["public-holidays", "business-days"] },
  { terms: ["zona", "horaria", "fuso", "horario", "timezone", "reunion", "meeting", "hora", "mundial", "reloj"], tools: ["world-clock"] },
  { terms: ["pomodoro", "cronometro", "temporizador", "timer", "stopwatch", "enfoque", "focus", "alarma"], tools: ["pomodoro-timer"] },
  { terms: ["subtitulos", "legendas", "subtitles", "srt", "vtt", "webvtt", "sincronizar", "desfase"], tools: ["subtitle-editor", "audio-transcribe"] },
  { terms: ["bcp", "bbva", "interbank", "scotiabank", "itau", "nubank", "banamex", "bancolombia", "tcea", "cat", "cet", "cae", "sac", "hipoteca", "hipotecario", "credito", "prestamo", "emprestimo", "loan", "mortgage", "cuota", "desgravamen", "amortizacion"], tools: ["loan-calculator"] },
  { terms: ["tir", "van", "npv", "irr", "interes", "compuesto", "juros", "compostos", "inversion", "ahorro", "compound", "payback", "flujo"], tools: ["compound-interest"] },
  { terms: ["cientifica", "cientifico", "scientific", "seno", "coseno", "cosseno", "tangente", "logaritmo", "logaritmos", "factorial", "fatorial", "raiz", "potencia", "potencias", "exponente", "trigonometria", "casio"], tools: ["scientific-calculator"] },
  { terms: ["grafica", "graficar", "funcion", "derivada", "integral", "trigonometria", "graph", "graphing", "calculus", "plot"], tools: ["math-grapher"] },
  { terms: ["ecuacion", "cuadratica", "matriz", "matrices", "determinante", "inversa", "sistema", "gauss", "algebra", "equation", "matrix", "quadratic"], tools: ["equation-solver"] },
  { terms: ["estadistica", "estatistica", "statistics", "media", "mediana", "moda", "desviacion", "varianza", "regresion", "correlacion", "histograma", "cuartil", "boxplot", "pearson"], tools: ["stats-calculator"] },
  { terms: ["sqlite", "sqlite3", "db", "sql", "base", "datos", "database", "query", "consulta", "tabla"], tools: ["sql-playground", "sql-formatter"] },
  { terms: ["geojson", "gpx", "kml", "mapa", "map", "ruta", "coordenadas", "gps", "poligono"], tools: ["map-viewer"] },
  { terms: ["diagrama", "diagram", "flowchart", "flujo", "secuencia", "mermaid", "erd", "entidad", "relacion"], tools: ["diagram-editor"] },
  { terms: ["seo", "serp", "google", "snippet", "og", "opengraph", "meta", "etiquetas"], tools: ["seo-preview", "schema-robots"] },
  { terms: ["schema", "jsonld", "robots", "sitemap", "crawler", "structured"], tools: ["schema-robots"] },
  { terms: ["clasificar", "categorizar", "classificar", "gastos", "etiquetar", "classifier", "pivot", "agrupar"], tools: ["data-classifier"] },
  { terms: ["word", "docx", "doc"], tools: ["pdf-word"] },
  { terms: ["excel", "xlsx", "hoja", "planilha", "spreadsheet"], tools: ["table-viewer", "excel-to-pdf", "pdf-to-excel", "data-classifier", "sql-playground"] },
  { terms: ["merge", "unir", "juntar", "combinar", "combine"], tools: ["pdf-merge", "image-merge", "video-merge", "audio-merge"] },
  { terms: ["compress", "comprimir", "pesado", "reducir", "peso", "bajar"], tools: ["pdf-compress", "image-compress", "video-compress"] },
  { terms: ["split", "dividir", "separar", "extraer", "paginas"], tools: ["pdf-split"] },
  { terms: ["background", "fondo", "fundo", "transparente", "png", "recortar"], tools: ["remove-background"] },
  { terms: ["ocr", "escanear", "escaneado", "scan", "texto"], tools: ["pdf-ocr", "image-to-text"] },
  { terms: ["whisper", "transcribir", "transcrever", "transcribe", "subtitulos", "srt", "vtt", "audio"], tools: ["audio-transcribe"] },
  { terms: ["whatsapp", "wa", "chat", "enlace", "link"], tools: ["whatsapp-link"] },
  { terms: ["qr", "codigo", "barras", "barcode", "escanear"], tools: ["qr-code", "qr-scanner", "barcode-generator"] },
  { terms: ["json", "yaml", "yml", "toml", "formatear", "validar"], tools: ["json-formatter", "data-converter"] },
  { terms: ["jwt", "token", "bearer", "base64", "hash", "sha256", "md5", "regex"], tools: ["jwt-decoder", "base64", "hash-generator", "regex-tester"] },
  { terms: ["factura", "boleta", "sunat", "sat", "cfdi", "dian", "cotizacion", "recibo", "invoice"], tools: ["invoice-generator", "invoice-xml"] },
  { terms: ["igv", "iva", "itbis", "impuesto", "tax", "vat"], tools: ["vat-calculator"] },
  { terms: ["heic", "iphone", "heif"], tools: ["heic-to-jpg"] },
  { terms: ["svg", "vector", "favicon", "icono"], tools: ["svg-converter", "favicon-generator"] },
  { terms: ["zip", "comprimido", "descomprimir", "rar"], tools: ["zip-files"] },
  { terms: ["latex", "markdown", "md", "pdf"], tools: ["markdown-latex"] },
  { terms: ["firma", "firmar", "sign", "signature"], tools: ["pdf-sign"] },
  { terms: ["contrasena", "password", "senha", "clave", "desbloquear", "proteger"], tools: ["password-generator", "pdf-unlock", "pdf-protect"] },
];

export type SearchableTool = {
  id: ToolId;
  name: string;
  description: string;
  keywords: string[];
};

const SMART_STOP_WORDS = new Set([
  "a",
  "al",
  "con",
  "da",
  "das",
  "de",
  "del",
  "do",
  "dos",
  "e",
  "el",
  "em",
  "en",
  "for",
  "in",
  "la",
  "las",
  "lo",
  "los",
  "mi",
  "mis",
  "na",
  "no",
  "o",
  "of",
  "on",
  "or",
  "os",
  "para",
  "por",
  "pra",
  "que",
  "se",
  "sin",
  "su",
  "the",
  "to",
  "tu",
  "um",
  "uma",
  "un",
  "una",
  "y",
]);

export function smartRankTools(query: string, entries: SearchableTool[], limit = 16): ToolId[] {
  const clean = normalize(query).replace(/^\./, "");
  const tokens = clean
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 2 && !SMART_STOP_WORDS.has(tok) && !/^\d+$/.test(tok));
  if (tokens.length === 0) return [];

  const aliasScores = new Map<ToolId, number>();
  for (const token of tokens) {
    const maxDist = token.length >= 7 ? 2 : token.length >= 4 ? 1 : 0;
    for (const group of ALIAS_BOOSTS) {
      let bestBonus = 0;
      for (const term of group.terms) {
        if (term === token) {
          bestBonus = Math.max(bestBonus, 14);
        } else if (token.length >= 3 && term.startsWith(token)) {
          bestBonus = Math.max(bestBonus, 9);
        } else if (maxDist > 0 && term.length >= 4 && damerauDistance(token, term, maxDist) <= maxDist) {
          bestBonus = Math.max(bestBonus, 7);
        }
      }
      if (bestBonus > 0) {
        for (const id of group.tools) {
          aliasScores.set(id, (aliasScores.get(id) ?? 0) + bestBonus);
        }
      }
    }
  }

  const scored: Array<{ id: ToolId; score: number }> = [];
  for (const entry of entries) {
    const nameNorm = normalize(entry.name);
    const kwNorm = entry.keywords.map(normalize);
    const descNorm = normalize(entry.description);
    const nameWords = nameNorm.split(/[^a-z0-9]+/).filter(Boolean);
    const kwWords = kwNorm.flatMap((k) => k.split(/[^a-z0-9]+/).filter(Boolean));
    const descWords = descNorm.split(/[^a-z0-9]+/).filter(Boolean);

    let score = aliasScores.get(entry.id) ?? 0;
    let matchedTokens = 0;

    if (nameNorm.includes(clean) && clean.length >= 3) score += 18;

    for (const tok of tokens) {
      let tokenScore = 0;
      const maxDist = tok.length >= 7 ? 2 : tok.length >= 4 ? 1 : 0;

      if (nameWords.some((w) => w === tok)) tokenScore = Math.max(tokenScore, 16);
      else if (nameWords.some((w) => w.startsWith(tok))) tokenScore = Math.max(tokenScore, 12);
      else if (nameNorm.includes(tok)) tokenScore = Math.max(tokenScore, 9);

      if (kwWords.some((w) => w === tok)) tokenScore = Math.max(tokenScore, 11);
      else if (kwWords.some((w) => w.startsWith(tok))) tokenScore = Math.max(tokenScore, 8);
      else if (kwNorm.some((k) => k.includes(tok))) tokenScore = Math.max(tokenScore, 6);

      if (descWords.some((w) => w === tok || w.startsWith(tok))) tokenScore = Math.max(tokenScore, 4);

      // Bounded fuzzy fallback on name & keywords for typo tolerance
      if (tokenScore === 0 && maxDist > 0) {
        if (nameWords.some((w) => w.length >= 4 && damerauDistance(tok, w, maxDist) <= maxDist)) {
          tokenScore = 8;
        } else if (kwWords.some((w) => w.length >= 4 && damerauDistance(tok, w, maxDist) <= maxDist)) {
          tokenScore = 6;
        }
      }

      if (tokenScore > 0) matchedTokens += 1;
      score += tokenScore;
    }

    // Bonus when every typed token hit (either directly or via alias)
    if (matchedTokens === tokens.length && tokens.length > 1) score += 8;

    if (score >= 4) scored.push({ id: entry.id, score });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.id);
}
