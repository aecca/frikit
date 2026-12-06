import { DownloadIcon, XIcon } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import { decodePreview, thumbnail, usePreviews } from "~/lib/codecs/thumbnail";
import { saveBlob, saveFiles } from "~/lib/download";
import { inspectImage, isClean, type Report } from "~/lib/metadata";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { cleanedName, cleanFile, placeText, readReport } from "./logic";

type Cleaned = { blob: Blob; name: string };
type Item = { id: string; file: File; preview?: string; report?: Report; cleaned?: Cleaned; failed?: boolean };
type Ready = Item & { report: Extract<Report, { status: "ready" }> };

async function reportOf(file: File): Promise<Report> {
  try {
    return readReport(new Uint8Array(await file.arrayBuffer()), file.name);
  } catch {
    return { status: "broken" };
  }
}

function Status({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden="true">
        <StatusMark ok={ok} label={label} />
      </span>
      {label}
    </span>
  );
}

export default function ImageMetadata({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-metadata"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const dates = useMemo(
    () => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }),
    [locale],
  );
  const [items, setItems] = useState<Item[]>([]);
  const [done, setDone] = useState<File[]>();
  const [cleaning, setCleaning] = useState(false);
  const previews = usePreviews();

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  async function add(files: File[]) {
    setDone(undefined);
    const added = files.map((file) => ({ id: crypto.randomUUID(), file, preview: previews.direct(file) }));
    setItems((current) => [...current, ...added]);
    for (const item of added) {
      const report = await reportOf(item.file);
      update(item.id, { report });
      if (item.preview || report.status !== "ready") continue;
      decodePreview(item.file).then(
        (blob) => update(item.id, { preview: previews.track(blob) }),
        () => undefined,
      );
    }
  }

  function remove(item: Item) {
    previews.release(item.preview);
    setItems((current) => current.filter((other) => other.id !== item.id));
    setDone(undefined);
  }

  const ready = items.filter((item): item is Ready => item.report?.status === "ready");
  const reading = items.some((item) => !item.report);
  const located = ready.filter((item) => item.report.location).length;

  async function clean() {
    setDone(undefined);
    setCleaning(true);
    try {
      const results: Cleaned[] = [];
      for (const item of ready) {
        if (item.cleaned) {
          results.push(item.cleaned);
          continue;
        }
        const { kind } = item.report;
        const blob = await cleanFile(item.file, kind).catch(() => undefined);
        if (!blob) {
          update(item.id, { failed: true });
          continue;
        }
        const cleaned = { blob, name: cleanedName(item.file.name, kind) };
        update(item.id, { cleaned, report: inspectImage(new Uint8Array(await blob.arrayBuffer())), failed: false });
        results.push(cleaned);
      }
      if (results.length === 0) return;
      await saveFiles(results, t.zipName);
      setDone(results.map((result) => new File([result.blob], result.name, { type: result.blob.type })));
    } finally {
      setCleaning(false);
    }
  }

  function describe(item: Item): ReactNode {
    const { report } = item;
    if (item.failed) return <span className="text-destructive">{t.failed}</span>;
    if (!report) return t.reading;
    if (report.status !== "ready") return <span className="text-destructive">{t[report.status]}</span>;
    const asJpg = report.kind === "heif" && !item.cleaned;
    if (isClean(report) && !asJpg) return <Status ok label={t.clean} />;
    const details: string[] = [];
    if (report.location) details.push(placeText(report.location, texts.directions, locale));
    if (report.takenAt !== undefined) details.push(t.taken(dates.format(report.takenAt)));
    if (report.camera) details.push(t.camera(report.camera));
    if (report.software) details.push(t.software(report.software));
    if (report.other) details.push(t.other);
    if (asJpg) details.push(t.asJpg);
    return (
      <div className="grid gap-1">
        {report.location && <Status ok={false} label={t.located} />}
        {isClean(report) && <Status ok label={t.clean} />}
        <p>{details.join(" · ")}</p>
      </div>
    );
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="image" multiple onFiles={add} />;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground tabular-nums">{t.summary(items.length, located)}</p>
        <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
      </div>
      <FileList>
        {items.map((item) => {
          const cleaned = item.cleaned;
          return (
            <FileRow
              key={item.id}
              {...thumbnail(item.preview, item.report?.status === "broken")}
              name={item.file.name}
              meta={describe(item)}
            >
              {cleaned && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t.download}: ${item.file.name}`}
                  onClick={() => saveBlob(cleaned.blob, cleaned.name)}
                >
                  <DownloadIcon />
                </Button>
              )}
              <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${item.file.name}`} onClick={() => remove(item)}>
                <XIcon />
              </Button>
            </FileRow>
          );
        })}
      </FileList>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" disabled={reading || cleaning || ready.length === 0} onClick={clean}>
          <DownloadIcon />
          {t.action}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {done ? t.done(done.length) : null}
        </p>
      </div>
      {done && <ContinueWith files={() => done} />}
    </div>
  );
}
