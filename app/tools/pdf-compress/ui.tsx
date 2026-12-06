import { DownloadIcon, FileTextIcon, XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import type { CompressLevel, PdfFault } from "~/lib/mupdf/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob, pdfName } from "~/lib/pdf-edit";
import { zipBlobs } from "~/lib/zip";
import { savedPercent, totals } from "./logic";

type Item = {
  id: string;
  file: File;
  results: Partial<Record<CompressLevel, Uint8Array | null>>;
  progress?: number;
  problem?: PdfFault;
};

type Done = Item & { result: Uint8Array | null };

export default function PdfCompress({ lang }: { lang: Lang }) {
  const t = useMessages().tools["pdf-compress"].ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [level, setLevel] = useState<CompressLevel>("recommended");
  const running = useRef(false);
  const engine = usePdfEngine(items.length > 0);
  const ready = engine.model.state === "ready";
  const pending = items.filter((item) => !item.problem && !(level in item.results)).length;

  function update(itemId: string, patch: (item: Item) => Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch(item) } : item)));
  }

  const nextJob = useEffectEvent((started: ReadonlySet<string>) => {
    const next = items.find((item) => !item.problem && !(level in item.results) && !started.has(`${item.id}:${level}`));
    return next && { next, wanted: level };
  });

  const work = useEffectEvent(async () => {
    if (running.current) return;
    running.current = true;
    const started = new Set<string>();
    try {
      for (;;) {
        const pdf = engine.engine.current;
        const job = nextJob(started);
        if (!pdf || !job) return;
        const { next, wanted } = job;
        started.add(`${next.id}:${wanted}`);
        update(next.id, () => ({ progress: 0 }));
        try {
          const result = await pdf.compress(next.file, wanted, (value) => update(next.id, () => ({ progress: value })));
          update(next.id, (item) => ({ progress: undefined, results: { ...item.results, [wanted]: result } }));
        } catch (error) {
          update(next.id, () => ({ progress: undefined, problem: faultOf(error) }));
        }
      }
    } finally {
      running.current = false;
    }
  });

  useEffect(() => {
    if (ready && pending > 0) void work();
  }, [ready, pending]);

  function add(files: File[]) {
    setItems((current) => [...current, ...files.map((file) => ({ id: crypto.randomUUID(), file, results: {} }))]);
  }

  function remove(item: Item) {
    setItems((current) => current.filter((other) => other.id !== item.id));
  }

  const done: Done[] = items.flatMap((item) => (!item.problem && level in item.results ? [{ ...item, result: item.results[level] ?? null }] : []));
  const busy = pending > 0;
  const compressed = done.filter((item): item is Done & { result: Uint8Array } => item.result !== null);
  const sum = totals(done.map((item) => ({ before: item.file.size, after: item.result?.length ?? null })));

  function outputFile(item: Done) {
    return item.result ? new File([pdfBlob(item.result)], pdfName(item.file.name, t.suffix), { type: "application/pdf" }) : item.file;
  }

  async function downloadAll() {
    if (compressed.length === 1) {
      saveBlob(pdfBlob(compressed[0].result), pdfName(compressed[0].file.name, t.suffix));
      return;
    }
    const files = compressed.map((item) => ({ name: pdfName(item.file.name, t.suffix), blob: pdfBlob(item.result) }));
    saveBlob(await zipBlobs(files), t.zipName);
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="pdf" multiple onFiles={add} />;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid gap-2">
          <span id={`${id}-level`} className="text-sm font-medium">
            {t.level}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-level`}
            aria-describedby={`${id}-hint`}
            value={level}
            onValueChange={setLevel}
            options={[
              { value: "recommended", label: t.levels.recommended },
              { value: "strong", label: t.levels.strong },
            ]}
          />
        </div>
        <p id={`${id}-hint`} className="pb-2 text-sm text-muted-foreground">
          {t.hints[level]}
        </p>
        <div className="ml-auto">
          <FileDrop lang={lang} kind="pdf" multiple compact onFiles={add} />
        </div>
      </div>
      <PdfEngineStatus engine={engine} />
      <FileList>
        {items.map((item) => {
          const result = item.results[level];
          return (
            <FileRow
              key={item.id}
              icon={<FileTextIcon />}
              name={item.file.name}
              meta={
                item.problem ? (
                  <span className="text-destructive">{t.problems[item.problem === "wrong-password" ? "password" : item.problem]}</span>
                ) : item.progress !== undefined ? (
                  t.working(Math.round(item.progress * 100))
                ) : result === undefined ? (
                  t.waiting
                ) : result === null ? (
                  t.kept(formatBytes(item.file.size, locale))
                ) : (
                  t.reduced(formatBytes(item.file.size, locale), formatBytes(result.length, locale), savedPercent(item.file.size, result.length))
                )
              }
            >
              {result && !item.problem && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t.download}: ${item.file.name}`}
                  onClick={() => saveBlob(pdfBlob(result), pdfName(item.file.name, t.suffix))}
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
        <Button size="lg" disabled={busy || compressed.length === 0} onClick={downloadAll}>
          <DownloadIcon />
          {compressed.length > 1 ? t.downloadAll : t.download}
        </Button>
        {!busy && done.length > 0 && (
          <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
            {sum.after < sum.before
              ? t.saved(formatBytes(sum.before - sum.after, locale), savedPercent(sum.before, sum.after))
              : t.nothingSaved}
          </p>
        )}
      </div>
      {!busy && compressed.length > 0 && <ContinueWith files={() => done.map(outputFile)} />}
    </div>
  );
}
