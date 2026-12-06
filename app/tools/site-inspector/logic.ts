export type SiteInspection = {
  requestedUrl: string;
  finalUrl: string;
  host: string;
  https: boolean;
  status: number;
  durationMs: number;
  hops: Array<{ url: string; status: number }>;
  headers: Record<string, string | null>;
  seo: {
    title: string;
    description: string;
    canonical: string;
    robots: string;
    ogTitle: string;
    ogDescription: string;
    ogImage: string;
    ogSiteName: string;
    twitterCard: string;
  };
  dns: {
    A: string[];
    AAAA: string[];
    MX: string[];
    NS: string[];
    TXT: string[];
    DMARC: string[];
    hasSpf: boolean;
    hasDmarc: boolean;
  };
  checkedAt: string;
};

export type AuditCheck = {
  key: string;
  ok: boolean;
  value: string;
};

export function evaluateAudit(data: SiteInspection): { score: number; checks: AuditCheck[] } {
  const checks: AuditCheck[] = [
    { key: "https", ok: data.https, value: data.https ? "HTTPS" : "HTTP" },
    { key: "title", ok: data.seo.title.length >= 15 && data.seo.title.length <= 65, value: data.seo.title ? `${data.seo.title.length} ch` : "—" },
    { key: "description", ok: data.seo.description.length >= 50 && data.seo.description.length <= 165, value: data.seo.description ? `${data.seo.description.length} ch` : "—" },
    { key: "canonical", ok: Boolean(data.seo.canonical), value: data.seo.canonical || "—" },
    { key: "ogImage", ok: Boolean(data.seo.ogImage), value: data.seo.ogImage ? "OK" : "—" },
    { key: "hsts", ok: Boolean(data.headers["strict-transport-security"]), value: data.headers["strict-transport-security"] ? "HSTS" : "—" },
    { key: "nosniff", ok: (data.headers["x-content-type-options"] ?? "").toLowerCase().includes("nosniff"), value: data.headers["x-content-type-options"] ?? "—" },
    { key: "referrer", ok: Boolean(data.headers["referrer-policy"]), value: data.headers["referrer-policy"] ?? "—" },
    { key: "spf", ok: data.dns.hasSpf, value: data.dns.hasSpf ? "SPF" : "—" },
    { key: "dmarc", ok: data.dns.hasDmarc, value: data.dns.hasDmarc ? "DMARC" : "—" },
  ];
  const passed = checks.filter((c) => c.ok).length;
  return { score: Math.round((passed / checks.length) * 100), checks };
}

export const sampleInspection: SiteInspection = {
  requestedUrl: "https://frikit.app",
  finalUrl: "https://frikit.app/",
  host: "frikit.app",
  https: true,
  status: 200,
  durationMs: 42,
  hops: [{ url: "https://frikit.app", status: 200 }],
  headers: {
    "strict-transport-security": "max-age=31536000; includeSubDomains",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-embedder-policy": "require-corp",
    "content-type": "text/html; charset=utf-8",
    server: "cloudflare",
  },
  seo: {
    title: "frikit — Herramientas gratis en tu navegador",
    description: "Herramientas gratuitas de PDF, imágenes, audio, video, datos y finanzas directo en tu navegador sin subir archivos.",
    canonical: "https://frikit.app/",
    robots: "index, follow",
    ogTitle: "frikit — Herramientas gratis en tu navegador",
    ogDescription: "Todo pasa en tu equipo. Nada se sube a internet.",
    ogImage: "https://frikit.app/og/es.png",
    ogSiteName: "frikit",
    twitterCard: "summary_large_image",
  },
  dns: {
    A: ["104.21.0.1", "172.67.0.1"],
    AAAA: ["2606:4700:3030::1"],
    MX: [],
    NS: ["cloudflare.com"],
    TXT: ["v=spf1 -all"],
    DMARC: ["v=DMARC1; p=reject"],
    hasSpf: true,
    hasDmarc: true,
  },
  checkedAt: "2026-12-06T12:00:00.000Z",
};
