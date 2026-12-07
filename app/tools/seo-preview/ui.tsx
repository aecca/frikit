import { cn } from "cn";
import { useId, useMemo, useRef, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, GlobeIcon, ImageIcon, LoaderCircleIcon, MonitorIcon, SmartphoneIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { buildSeoHeadHtml, descriptionStatus, type MetricStatus, parseBreadcrumb, type SeoInput, titleStatus } from "./logic";

function badgeColor(status: MetricStatus) {
  if (status === "good") return "text-success";
  if (status === "long") return "text-destructive";
  return "text-muted-foreground";
}

export default function SeoPreview({ lang: _lang }: { lang: Lang }) {
  const texts = useMessages().tools["seo-preview"];
  const t = texts.ui;
  const id = useId();
  const imgInput = useRef<HTMLInputElement>(null);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [localImage, setLocalImage] = useState<File | null>(null);
  const localImageUrl = useObjectUrl(localImage);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [form, setForm] = useState<SeoInput>({
    title: t.sampleTitle,
    description: t.sampleDescription,
    url: "https://frikit.app/pdf-a-word",
    siteName: "frikit",
    imageUrl: "https://frikit.app/og/es-pdf.png",
    twitterCard: "summary_large_image",
    robots: "index, follow",
  });

  const titleMetric = useMemo(() => titleStatus(form.title), [form.title]);
  const descMetric = useMemo(() => descriptionStatus(form.description), [form.description]);
  const crumb = useMemo(() => parseBreadcrumb(form.url), [form.url]);
  const html = useMemo(() => buildSeoHeadHtml(form), [form]);
  const sameOriginPreview = form.imageUrl.startsWith("/")
    ? form.imageUrl
    : form.imageUrl.startsWith("https://frikit.app/")
      ? form.imageUrl.slice("https://frikit.app".length)
      : null;
  const previewSrc = localImageUrl ?? sameOriginPreview;

  async function importFromUrl() {
    const clean = form.url.trim();
    if (!clean) return;
    setImporting(true);
    setImportError(null);
    try {
      const res = await fetch(`/api/inspect?url=${encodeURIComponent(clean)}`);
      const data = (await res.json()) as {
        finalUrl?: string;
        seo?: { title?: string; description?: string; canonical?: string; robots?: string; ogImage?: string; ogSiteName?: string };
        error?: string;
      };
      if (!res.ok || !data.seo) {
        setImportError(data.error ?? "Error");
        return;
      }
      const rawRobots = (data.seo.robots ?? "").toLowerCase();
      const nextRobots: SeoInput["robots"] = rawRobots.includes("noindex")
        ? rawRobots.includes("nofollow")
          ? "noindex, nofollow"
          : "noindex, follow"
        : "index, follow";
      setForm((prev) => ({
        ...prev,
        title: data.seo?.title || prev.title,
        description: data.seo?.description || prev.description,
        url: data.seo?.canonical || data.finalUrl || prev.url,
        siteName: data.seo?.ogSiteName || prev.siteName,
        imageUrl: data.seo?.ogImage || prev.imageUrl,
        robots: data.seo?.robots ? nextRobots : prev.robots,
      }));
    } catch {
      setImportError("Offline");
    } finally {
      setImporting(false);
    }
  }

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{t.serpHeading}</h2>
          <SegmentedControl
            aria-label={t.serpHeading}
            value={device}
            onValueChange={setDevice}
            options={[
              { value: "desktop", label: <span className="inline-flex items-center gap-1.5"><MonitorIcon className="size-3.5" />{t.desktop}</span> },
              { value: "mobile", label: <span className="inline-flex items-center gap-1.5"><SmartphoneIcon className="size-3.5" />{t.mobile}</span> },
            ]}
          />
        </div>

        {/* Google SERP Preview */}
        <div className={cn("rounded-xl border bg-white p-5 text-zinc-900 shadow-xs", device === "mobile" ? "max-w-[390px]" : "max-w-[650px]")}>
          <div className="flex items-center gap-2.5">
            <span className="grid size-7 shrink-0 place-items-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-600">
              <GlobeIcon className="size-3.5" />
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-medium text-zinc-900">{form.siteName || crumb.host}</p>
              <p className="truncate text-xs text-zinc-600">{crumb.trail}</p>
            </div>
          </div>
          <p className={cn("mt-2 font-normal text-[#1a0dab] hover:underline", device === "mobile" ? "text-[18px] leading-snug line-clamp-2" : "text-[20px] leading-snug truncate")}>
            {form.title || t.sampleTitle}
          </p>
          <p className="mt-1 line-clamp-2 text-[14px] leading-relaxed text-[#4d5156]">
            {form.description || t.sampleDescription}
          </p>
        </div>

        {/* Social Card Preview (OG / WhatsApp / LinkedIn / X) */}
        <div className="grid gap-2">
          <h2 className="text-sm font-semibold">{t.socialHeading}</h2>
          <div className="max-w-[520px] overflow-hidden rounded-xl border bg-card shadow-xs">
            <div className="grid aspect-[1200/630] w-full place-items-center overflow-hidden bg-muted/60">
              {previewSrc ? (
                <img src={previewSrc} alt="" className="size-full object-cover" />
              ) : (
                <div className="grid justify-items-center gap-1.5 px-6 text-center text-xs text-muted-foreground">
                  <ImageIcon className="size-6 opacity-60" />
                  <span>{form.imageUrl ? t.remotePreviewHint : t.noImageHint}</span>
                </div>
              )}
            </div>
            <div className="grid gap-1 border-t p-3.5">
              <p className="truncate text-xs uppercase tracking-wide text-muted-foreground">{crumb.host}</p>
              <p className="line-clamp-2 text-[15px] font-semibold leading-snug">{form.title || t.sampleTitle}</p>
              <p className="line-clamp-2 text-xs text-muted-foreground">{form.description || t.sampleDescription}</p>
            </div>
          </div>
        </div>

        {/* Highlighted HTML Output */}
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{t.htmlHeading}</h2>
            <CopyButton value={html} size="sm" />
          </div>
          <CodeView code={html} language="html" lineNumbers className="max-h-72" />
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup
          label={t.titleLabel}
          value={
            <span className={cn("text-xs tabular-nums", badgeColor(titleMetric.status))}>
              {titleMetric.chars} · {titleMetric.px}/600 px
            </span>
          }
        >
          <Input
            id={`${id}-title`}
            value={form.title}
            onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
          />
          <p className="text-xs text-muted-foreground">{t.statusHint[titleMetric.status]}</p>
        </PanelGroup>

        <PanelGroup
          label={t.descLabel}
          value={
            <span className={cn("text-xs tabular-nums", badgeColor(descMetric.status))}>
              {descMetric.chars} · {descMetric.px}/920 px
            </span>
          }
        >
          <Textarea
            id={`${id}-desc`}
            rows={3}
            value={form.description}
            onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
            className="min-h-20 text-sm"
          />
          <p className="text-xs text-muted-foreground">{t.statusHint[descMetric.status]}</p>
        </PanelGroup>

        <PanelGroup label={t.urlLabel}>
          <div className="flex gap-1.5">
            <Input value={form.url} onChange={(event) => setForm((prev) => ({ ...prev, url: event.target.value }))} className="min-w-0 flex-1" />
            <Button variant="outline" size="sm" disabled={importing} onClick={() => void importFromUrl()}>
              {importing ? <LoaderCircleIcon className="size-3.5 animate-spin" /> : <DownloadIcon className="size-3.5" />}
              {t.importUrl}
            </Button>
          </div>
          {importError && <p className="text-xs text-destructive">{importError}</p>}
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-site`} className="text-xs font-normal text-muted-foreground">
              {t.siteNameLabel}
            </Label>
            <Input id={`${id}-site`} value={form.siteName} onChange={(event) => setForm((prev) => ({ ...prev, siteName: event.target.value }))} />
          </div>
        </PanelGroup>

        <PanelGroup label={t.imageLabel}>
          <Input
            value={form.imageUrl}
            placeholder="https://…"
            onChange={(event) => setForm((prev) => ({ ...prev, imageUrl: event.target.value }))}
          />
          <input
            ref={imgInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              event.target.value = "";
              if (file) setLocalImage(file);
            }}
          />
          <Button variant="outline" size="sm" onClick={() => imgInput.current?.click()}>
            <ImageIcon />
            {t.pickLocalImage}
          </Button>
        </PanelGroup>

        <PanelGroup label={t.robotsLabel}>
          <SegmentedControl
            aria-label={t.robotsLabel}
            value={form.robots}
            onValueChange={(robots) => setForm((prev) => ({ ...prev, robots }))}
            options={[
              { value: "index, follow", label: "index" },
              { value: "noindex, follow", label: "noindex" },
              { value: "noindex, nofollow", label: "none" },
            ]}
          />
        </PanelGroup>

        <PanelResult>
          <CopyButton value={html} label={t.copyHtml} />
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
