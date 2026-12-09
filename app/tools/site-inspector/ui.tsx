import { useEffect, useMemo, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { CheckCircle2Icon, ChevronRightIcon, LoaderCircleIcon, SearchIcon, XCircleIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Input } from "~/components/ui/input";
import { useMessages } from "~/i18n/context";
import { takeText } from "~/lib/handoff";
import type { Lang } from "~/lib/paths";
import { evaluateAudit, sampleInspection, type SiteInspection } from "./logic";

export default function SiteInspector({ lang: _lang }: { lang: Lang }) {
  const texts = useMessages().tools["site-inspector"];
  const t = texts.ui;
  const [urlText, setUrlText] = useState("https://frikit.app");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<SiteInspection>(sampleInspection);

  const audit = useMemo(() => evaluateAudit(report), [report]);
  const rawJson = useMemo(() => JSON.stringify(report, null, 2), [report]);

  async function inspect(target = urlText) {
    const clean = target.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/inspect?url=${encodeURIComponent(clean)}`);
      const data = (await res.json()) as SiteInspection & { error?: string };
      if (!res.ok || data.error) {
        setError(data.error ?? t.fetchError);
        return;
      }
      setReport(data);
    } catch {
      setError(t.fetchError);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const handed = takeText();
    if (!handed) return;
    setUrlText(handed);
    void inspect(handed);
  }, []);

  return (
    <div className="grid gap-8">
      {/* URL Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void inspect();
        }}
        className="flex flex-wrap gap-2"
      >
        <Input
          value={urlText}
          onChange={(e) => setUrlText(e.target.value)}
          placeholder="https://tusitio.com"
          className="min-w-0 flex-1 font-mono text-sm"
        />
        <MainButton type="submit" disabled={loading}>
          {loading ? <LoaderCircleIcon className="animate-spin" /> : <SearchIcon />}
          {t.analyze}
        </MainButton>
      </form>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {/* Single Calm Summary Strip */}
      <dl className="grid divide-y rounded-xl border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0 tabular-nums">
        <div className="p-4 sm:p-5">
          <dt className="text-xs text-muted-foreground">{t.scoreLabel}</dt>
          <dd className="mt-1 text-3xl font-semibold tracking-tight">
            {audit.score} <span className="text-lg font-normal text-muted-foreground">/ 100</span>
          </dd>
        </div>
        <div className="p-4 sm:p-5">
          <dt className="text-xs text-muted-foreground">{t.statusLabel}</dt>
          <dd className="mt-1 font-mono text-2xl font-semibold">HTTP {report.status}</dd>
          <dd className="mt-0.5 text-xs text-muted-foreground">
            {report.durationMs} ms · {report.hops.length} hop(s)
          </dd>
        </div>
        <div className="p-4 sm:p-5">
          <dt className="text-xs text-muted-foreground">{t.emailAuthLabel}</dt>
          <dd className="mt-1.5 text-sm font-semibold">
            SPF: {report.dns.hasSpf ? "OK" : "—"} · DMARC: {report.dns.hasDmarc ? "OK" : "—"}
          </dd>
          <dd className="mt-0.5 truncate text-xs text-muted-foreground">{report.host}</dd>
        </div>
      </dl>

      {/* Main 2-Column Content: SEO + DNS on left, Checklist on right */}
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)] lg:gap-10">
        <div className="grid content-start gap-8">
          <section className="grid gap-3">
            <h2 className="text-sm font-semibold">{t.seoHeading}</h2>
            <dl className="divide-y rounded-xl border bg-card text-xs">
              {[
                { k: "Title", v: report.seo.title },
                { k: "Description", v: report.seo.description },
                { k: "Canonical", v: report.seo.canonical },
                { k: "OG Image", v: report.seo.ogImage },
                { k: "Robots", v: report.seo.robots },
              ].map((row) => (
                <div key={row.k} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[7rem_1fr]">
                  <dt className="font-medium text-muted-foreground">{row.k}</dt>
                  <dd className="break-all font-mono">{row.v || "—"}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="grid gap-3">
            <h2 className="text-sm font-semibold">{t.dnsHeading}</h2>
            <dl className="divide-y rounded-xl border bg-card text-xs">
              {(["A", "AAAA", "MX", "NS", "TXT", "DMARC"] as const).map((rec) => (
                <div key={rec} className="grid gap-1 px-4 py-2.5 sm:grid-cols-[5.5rem_1fr]">
                  <dt className="font-mono font-medium text-muted-foreground">{rec}</dt>
                  <dd className="break-all font-mono">{report.dns[rec].length > 0 ? report.dns[rec].join(" · ") : "—"}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <aside className="grid content-start gap-3">
          <h2 className="text-sm font-semibold">{t.checklistHeading}</h2>
          <ul className="divide-y rounded-xl border bg-card text-xs">
            {audit.checks.map((c) => (
              <li key={c.key} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                <span className="inline-flex items-center gap-2 font-medium">
                  {c.ok ? (
                    <CheckCircle2Icon className="size-4 shrink-0 text-success" />
                  ) : (
                    <XCircleIcon className="size-4 shrink-0 text-muted-foreground/70" />
                  )}
                  {c.key.toUpperCase()}
                </span>
                <span className="max-w-32 truncate font-mono text-[11px] text-muted-foreground">{c.value}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-pretty text-muted-foreground">{t.readOnlyNote}</p>
        </aside>
      </div>

      {/* Collapsible Raw JSON */}
      <details className="group border-t pt-4">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
          <span className="inline-flex items-center gap-1.5">
            <ChevronRightIcon aria-hidden className="size-4 transition-transform duration-150 group-open:rotate-90" />
            JSON
          </span>
          <span onClick={(e) => e.stopPropagation()}>
            <CopyButton value={rawJson} label={t.copyReport} size="sm" />
          </span>
        </summary>
        <div className="mt-3">
          <CodeView code={rawJson} language="json" className="max-h-72" />
        </div>
      </details>
    </div>
  );
}
