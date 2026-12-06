import { CheckCircle2Icon, GlobeIcon, LoaderCircleIcon, SearchIcon, XCircleIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Canvas, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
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

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-4">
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
          <Button type="submit" disabled={loading}>
            {loading ? <LoaderCircleIcon className="animate-spin" /> : <SearchIcon />}
            {t.analyze}
          </Button>
        </form>

        {error && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        {/* Score + Redirects */}
        <div className="grid gap-3 sm:grid-cols-3 tabular-nums">
          <div className="rounded-xl border border-brand/30 bg-brand/5 p-4">
            <span className="text-xs font-medium text-brand">{t.scoreLabel}</span>
            <p className="mt-1 text-3xl font-semibold">{audit.score} / 100</p>
          </div>
          <div className="rounded-xl border bg-card p-4">
            <span className="text-xs text-muted-foreground">{t.statusLabel}</span>
            <p className="mt-1 font-mono text-2xl font-semibold">HTTP {report.status}</p>
            <p className="text-xs text-muted-foreground">{report.durationMs} ms · {report.hops.length} hop(s)</p>
          </div>
          <div className="rounded-xl border bg-card p-4">
            <span className="text-xs text-muted-foreground">{t.emailAuthLabel}</span>
            <p className="mt-1 text-sm font-semibold">
              SPF: {report.dns.hasSpf ? "OK" : "—"} · DMARC: {report.dns.hasDmarc ? "OK" : "—"}
            </p>
            <p className="truncate text-xs text-muted-foreground">{report.host}</p>
          </div>
        </div>

        {/* SEO Meta & Redirect Chain */}
        <section className="grid gap-3 rounded-xl border bg-card p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <GlobeIcon className="size-4 text-muted-foreground" />
            {t.seoHeading}
          </h2>
          <dl className="grid gap-2 text-xs">
            {[
              { k: "Title", v: report.seo.title },
              { k: "Description", v: report.seo.description },
              { k: "Canonical", v: report.seo.canonical },
              { k: "OG Image", v: report.seo.ogImage },
              { k: "Robots", v: report.seo.robots },
            ].map((row) => (
              <div key={row.k} className="grid gap-0.5 border-b pb-1.5 last:border-b-0 sm:grid-cols-[7rem_1fr]">
                <dt className="font-medium text-muted-foreground">{row.k}</dt>
                <dd className="break-all font-mono">{row.v || "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* DNS Records */}
        <section className="grid gap-3 rounded-xl border bg-card p-4">
          <h2 className="text-sm font-semibold">{t.dnsHeading}</h2>
          <dl className="grid gap-2 text-xs">
            {(["A", "AAAA", "MX", "NS", "TXT", "DMARC"] as const).map((rec) => (
              <div key={rec} className="grid gap-0.5 border-b pb-1.5 last:border-b-0 sm:grid-cols-[5rem_1fr]">
                <dt className="font-mono font-semibold text-muted-foreground">{rec}</dt>
                <dd className="break-all font-mono">{report.dns[rec].length > 0 ? report.dns[rec].join(" · ") : "—"}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className="grid gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">JSON</span>
            <CopyButton value={rawJson} size="sm" />
          </div>
          <CodeView code={rawJson} language="json" className="max-h-56" />
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.checklistHeading}>
          <ul className="grid gap-1.5 text-xs">
            {audit.checks.map((c) => (
              <li key={c.key} className="flex items-center justify-between gap-2 rounded-lg border bg-background px-2.5 py-2">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {c.ok ? <CheckCircle2Icon className="size-4 text-emerald-600" /> : <XCircleIcon className="size-4 text-muted-foreground" />}
                  {c.key.toUpperCase()}
                </span>
                <span className="max-w-36 truncate font-mono text-[11px] text-muted-foreground">{c.value}</span>
              </li>
            ))}
          </ul>
          <p className="text-[11.5px] text-pretty text-muted-foreground">{t.readOnlyNote}</p>
        </PanelGroup>

        <PanelResult>
          <CopyButton value={rawJson} label={t.copyReport} />
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
