import { cn } from "cn";
import { type MouseEvent, useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, CheckBoldIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { PageThumbnail, type PdfPages, usePdfPages } from "~/components/pdf-pages";
import { CanvasPageGrid, PdfLoading, WorkingOver } from "~/components/pdf-workspace";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes, zipFiles } from "~/lib/files";
import { mapLimit } from "~/lib/limit";
import { useNumberLocale } from "~/lib/numbers";
import { afterPaint, useSlow } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { imageName, imageSize, type PageFormat, pageImage, zipName } from "./logic";
import { useLinkedOption } from "~/lib/tool-options";

type Source = { id: string; file: File };
type ConverterProps = { lang: Lang; file: File; onFiles: (files: File[]) => void };
type Image = { name: string; blob: Blob };
type Done = { count: number; size: number; files: File[] };
type Step = { page: number; total: number };

const formatLabels: Record<PageFormat, string> = { jpeg: "JPG", png: "PNG" };

export default function PdfToImages({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<Source | null>(null);

  function open(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="pdf" onFiles={open} />
      </WorkspaceEmpty>
    );
  }
  return <Converter key={source.id} lang={lang} file={source.file} onFiles={open} />;
}

function Converter({ lang, file, onFiles }: ConverterProps) {
  const state = usePdfPages(file);
  if (state.status === "ready") return <Pages lang={lang} file={file} onFiles={onFiles} pages={state.pages} />;
  return <PdfLoading lang={lang} file={file} problem={state.status === "problem" ? state.problem : undefined} onFiles={onFiles} />;
}

async function zipImages(images: Image[]) {
  return zipFiles(await Promise.all(images.map(async (image) => ({ name: image.name, data: new Uint8Array(await image.blob.arrayBuffer()) }))));
}

function pageNumbers(count: number) {
  return Array.from({ length: count }, (_, index) => index + 1);
}

function useSelection(numbers: number[], onChange: () => void) {
  const [selected, setSelected] = useState(() => new Set(numbers));
  const anchor = useRef<number | null>(null);

  function toggle(page: number, event: MouseEvent) {
    const start = anchor.current;
    const [from, to] = event.shiftKey && start !== null ? [Math.min(start, page), Math.max(start, page)] : [page, page];
    anchor.current = page;
    setSelected((current) => {
      const pick = !current.has(page);
      const next = new Set(current);
      for (let number = from; number <= to; number += 1) {
        if (pick) next.add(number);
        else next.delete(number);
      }
      return next;
    });
    onChange();
  }

  function chooseAll(all: boolean) {
    anchor.current = null;
    setSelected(new Set(all ? numbers : []));
    onChange();
  }

  return { selected, toggle, chooseAll };
}

function Pages({ lang, file, onFiles, pages }: ConverterProps & { pages: PdfPages }) {
  const texts = useMessages().tools["pdf-to-images"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const count = pages.sizes.length;
  const numbers = pageNumbers(count);
  const [format, setFormat] = useLinkedOption("pdf-to-images", "format", "jpeg");
  const [quality, setQuality] = useLinkedOption("pdf-to-images", "resolution", "normal");
  const [progress, setProgress] = useState<Step | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [failed, setFailed] = useState(false);
  const job = useRef<AbortController | null>(null);
  const { selected, toggle, chooseAll } = useSelection(numbers, restart);
  const first = selected.size > 0 ? Math.min(...selected) : 1;
  const pixels = imageSize(pages.sizes[first - 1], quality);
  const value = progress && progress.total > 1 ? (progress.page - 1) / progress.total : null;
  const late = useSlow(progress !== null);

  useEffect(() => {
    const current = job;
    return () => current.current?.abort();
  }, []);

  function restart() {
    job.current?.abort();
    setProgress(null);
    setDone(null);
    setFailed(false);
  }

  async function convert() {
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    const { signal } = controller;
    const chosen = [...selected].sort((a, b) => a - b);
    setDone(null);
    setFailed(false);
    setProgress({ page: 1, total: chosen.length });
    await afterPaint();
    try {
      const images = await mapLimit(chosen, 1, async (page, position) => {
        signal.throwIfAborted();
        setProgress({ page: position + 1, total: chosen.length });
        const blob = await pageImage(pages.document, page, pages.sizes[page - 1], format, quality);
        return { name: imageName(file.name, page, count, format), blob };
      });
      if (signal.aborted) return;
      const result = images.length === 1 ? images[0].blob : await zipImages(images);
      if (signal.aborted) return;
      saveBlob(result, images.length === 1 ? images[0].name : zipName(file.name));
      const files = images.map((image) => new File([image.blob], image.name, { type: image.blob.type }));
      setDone({ count: images.length, size: result.size, files });
    } catch {
      if (!signal.aborted) setFailed(true);
    } finally {
      if (!signal.aborted) setProgress(null);
    }
  }

  function note() {
    if (failed) return t.failed;
    if (done) return t.done(done.count, formatBytes(done.size, locale));
    if (selected.size === 0) return t.pick;
    return t.plan(selected.size, formatLabels[format]);
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={`${t.pages(count)} · ${formatBytes(file.size, locale)}`}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>
        <WorkingOver working={late && progress && <Working title={t.progress(progress.page, progress.total)} value={value} />}>
          <CanvasPageGrid aria-label={t.list} aspect={pages.aspect}>
            {numbers.map((page) => (
              <PageChoice key={page} pages={pages} page={page} label={t.page(page)} picked={selected.has(page)} onToggle={toggle} />
            ))}
          </CanvasPageGrid>
        </WorkingOver>
      </Canvas>
      <Panel aria-label={texts.name}>
        {count > 1 && (
          <PanelGroup label={t.list} value={t.chosen(selected.size, count)}>
            <div className="-mx-2 flex flex-wrap">
              <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => chooseAll(true)}>
                {t.all}
              </Button>
              <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => chooseAll(false)}>
                {t.none}
              </Button>
            </div>
          </PanelGroup>
        )}
        <PanelGroup label={t.format} labelId={`${id}-format`}>
          <SegmentedControl
            aria-labelledby={`${id}-format`}
            value={format}
            onValueChange={(value) => {
              setFormat(value);
              restart();
            }}
            options={[
              { value: "jpeg", label: formatLabels.jpeg },
              { value: "png", label: formatLabels.png },
            ]}
          />
        </PanelGroup>
        <PanelGroup label={t.resolution} labelId={`${id}-resolution`} value={`${pixels.width} × ${pixels.height} px`}>
          <SegmentedControl
            aria-labelledby={`${id}-resolution`}
            value={quality}
            onValueChange={(value) => {
              setQuality(value);
              restart();
            }}
            options={[
              { value: "normal", label: t.normal },
              { value: "high", label: t.high },
            ]}
          />
        </PanelGroup>
        <PanelResult>
          <p aria-live="polite" className={cn("min-h-5 text-sm text-pretty tabular-nums", failed ? "text-destructive" : "text-muted-foreground")}>
            {note()}
          </p>
          {progress ? (
            <WorkingButton className="w-full" label={t.progress(progress.page, progress.total)} value={value} />
          ) : (
            <MainButton size="lg" className="w-full" disabled={selected.size === 0} onClick={convert}>
              <DownloadIcon />
              {selected.size === 1 ? t.downloadOne : t.downloadMany}
            </MainButton>
          )}
          {done && <ContinueWith className="w-full justify-center" files={() => done.files} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function PageChoice({
  pages,
  page,
  label,
  picked,
  onToggle,
}: {
  pages: PdfPages;
  page: number;
  label: string;
  picked: boolean;
  onToggle: (page: number, event: MouseEvent) => void;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={picked}
        aria-label={label}
        onClick={(event) => onToggle(page, event)}
        className="group grid w-full gap-1.5 rounded-md outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="relative block transition-transform duration-200 group-hover:-translate-y-0.5">
          <PageThumbnail pages={pages} index={page - 1} />
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 rounded-sm ring-foreground transition-shadow duration-200",
              picked ? "ring-2" : "ring-0 group-hover:ring-1 group-hover:ring-foreground/25",
            )}
          />
          {picked && (
            <span className="absolute top-1.5 right-1.5 grid size-5.5 place-items-center rounded-full bg-foreground text-background">
              <CheckBoldIcon className="size-3.5" />
            </span>
          )}
        </span>
        <span className="text-center text-[13px] text-muted-foreground tabular-nums group-aria-pressed:font-medium group-aria-pressed:text-foreground">
          {page}
        </span>
      </button>
    </li>
  );
}
