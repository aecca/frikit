import { type ReactNode, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, FileWarningIcon, XIcon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { NumberField } from "~/components/number-field";
import { usePdfPages } from "~/components/pdf-pages";
import { CanvasPageGrid, CanvasPages } from "~/components/pdf-workspace";
import { ThumbStrip } from "~/components/thumb-strip";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import type { CompressLevel, PdfFault } from "~/lib/mupdf/types";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob, pdfName } from "~/lib/pdf-edit";
import { planStep } from "~/lib/plan";
import { zipBlobs } from "~/lib/zip";
import { useCovers } from "./covers";
import { fitLevel, limitBytes, overLimit, savedPercent, sizeAt, totals } from "./logic";

type Item = {
  id: string;
  file: File;
  results: Partial<Record<CompressLevel, Uint8Array | null>>;
  progress?: number;
  problem?: PdfFault;
  cover?: string;
  pages?: number;
};

type Done = Item & { result: Uint8Array | null };
type Target = { limit: string; unit: "KB" | "MB" };
type Update = (itemId: string, patch: (item: Item) => Partial<Item>) => void;
type Engine = ReturnType<typeof usePdfEngine>;

function plannedTarget(locale: string): Target | null {
  const size = planStep("pdf-compress")?.size;
  return size ? { limit: formatNumber(size.value, locale), unit: size.unit } : null;
}

function compressedOf(item: Item) {
  return { before: item.file.size, results: item.results };
}

function problemKey(fault: PdfFault) {
  return fault === "wrong-password" ? "password" : fault;
}

export default function PdfCompress({ lang }: { lang: Lang }) {
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const covers = useCovers();
  const engine = usePdfEngine(items.length > 0);

  function update(itemId: string, patch: (item: Item) => Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch(item) } : item)));
  }

  function add(files: File[]) {
    const added: Item[] = files.map((file) => ({ id: crypto.randomUUID(), file, results: {} }));
    setItems((current) => [...current, ...added]);
    setSelectedId(added[0]?.id ?? null);
    for (const item of added) covers.draw(item.file, ({ url, pages }) => update(item.id, () => ({ cover: url, pages })));
  }

  function remove(item: Item) {
    const index = items.findIndex((other) => other.id === item.id);
    const rest = items.filter((other) => other.id !== item.id);
    setItems((current) => current.filter((other) => other.id !== item.id));
    setSelectedId(rest[Math.min(index, rest.length - 1)]?.id ?? null);
  }

  const selected = items.find((item) => item.id === selectedId) ?? items[0];

  if (!selected) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="pdf" multiple onFiles={add} />
      </WorkspaceEmpty>
    );
  }

  return (
    <Compressor
      lang={lang}
      items={items}
      selected={selected}
      engine={engine}
      onSelect={setSelectedId}
      onAdd={add}
      onRemove={remove}
      onUpdate={update}
    />
  );
}

function useCompression(items: Item[], level: CompressLevel, engine: Engine, update: Update) {
  const running = useRef(false);
  const ready = engine.model.state === "ready";
  const pending = items.filter((item) => !item.problem && !(level in item.results)).length;

  const nextJob = useEffectEvent((started: ReadonlySet<string>) => {
    const next = items.find((item) => !item.problem && !(level in item.results) && !started.has(`${item.id}:${level}`));
    return next && { next, wanted: level };
  });

  const work = useEffectEvent(async () => {
    if (running.current) return;
    running.current = true;
    const started = new Set<string>();

    async function compressNext(): Promise<void> {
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
      return compressNext();
    }

    try {
      await compressNext();
    } finally {
      running.current = false;
    }
  });

  useEffect(() => {
    if (ready && pending > 0) void work();
  }, [ready, pending]);
}

function useTarget(lang: Lang) {
  const locale = useNumberLocale(lang);
  const [target, setTarget] = useState(() => plannedTarget(locale));
  const value = target ? parseNumber(target.limit, locale) : null;
  const limit = target ? limitBytes(value, target.unit) : null;
  const limitText = target && value !== null ? `${formatNumber(value, locale)} ${target.unit}` : "";
  return { target, setTarget, limit, limitText };
}

type CompressorProps = {
  lang: Lang;
  items: Item[];
  selected: Item;
  engine: Engine;
  onSelect: (id: string) => void;
  onAdd: (files: File[]) => void;
  onRemove: (item: Item) => void;
  onUpdate: Update;
};

function Compressor({ lang, items, selected, engine, onSelect, onAdd, onRemove, onUpdate }: CompressorProps) {
  const texts = useMessages().tools["pdf-compress"];
  const [chosen, setChosen] = useState<CompressLevel | null>(null);
  const { target, setTarget, limit, limitText } = useTarget(lang);
  const usable = items.filter((item) => !item.problem);
  const level = chosen ?? (limit === null ? "recommended" : fitLevel(usable.map(compressedOf), limit));
  useCompression(items, level, engine, onUpdate);

  return (
    <Workspace>
      <CompressCanvas
        lang={lang}
        items={items}
        selected={selected}
        level={level}
        limit={limit}
        onSelect={onSelect}
        onAdd={onAdd}
        onRemove={onRemove}
      />
      <Panel aria-label={texts.name}>
        <MemoryWarning neededMb={Math.max(90, Math.round((items.reduce((sum, item) => sum + item.file.size, 0) / 1048576) * 4))} />
        {target && (
          <TargetField
            target={target}
            invalid={limit === null}
            onChange={(next) => {
              setTarget(next);
              setChosen(null);
            }}
          />
        )}
        <LevelField level={level} onChange={setChosen} />
        <CompressResult lang={lang} engine={engine} items={usable} level={level} limit={limit} limitText={limitText} />
      </Panel>
    </Workspace>
  );
}

type CompressCanvasProps = {
  lang: Lang;
  items: Item[];
  selected: Item;
  level: CompressLevel;
  limit: number | null;
  onSelect: (id: string) => void;
  onAdd: (files: File[]) => void;
  onRemove: (item: Item) => void;
};

function CompressCanvas({ lang, items, selected, level, limit, onSelect, onAdd, onRemove }: CompressCanvasProps) {
  const t = useMessages().tools["pdf-compress"].ui;
  const locale = useNumberLocale(lang);

  function note(item: Item) {
    if (item.problem) return "—";
    const after = sizeAt(compressedOf(item), level);
    if (after === undefined) return "…";
    return limit === null ? `−${savedPercent(item.file.size, after)} %` : formatBytes(after, locale);
  }

  const selectedAfter = sizeAt(compressedOf(selected), level);
  const sizes = [formatBytes(selected.file.size, locale), items.length > 1 && !selected.problem && selectedAfter !== undefined ? formatBytes(selectedAfter, locale) : null]
    .filter(Boolean)
    .join(" → ");
  const meta = [selected.pages ? t.pages(selected.pages) : null, sizes].filter(Boolean).join(" · ");

  return (
    <Canvas aria-label={selected.file.name}>
      <CanvasBar title={selected.file.name} meta={meta}>
        {items.length > 1 && (
          <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${selected.file.name}`} onClick={() => onRemove(selected)}>
            <XIcon />
          </Button>
        )}
        <FileDrop lang={lang} kind="pdf" multiple compact onFiles={onAdd} />
      </CanvasBar>
      {items.length > 1 && (
        <ThumbStrip
          items={items.map((item) => ({ id: item.id, name: item.file.name, preview: item.cover, failed: Boolean(item.problem), note: note(item) }))}
          selectedId={selected.id}
          onSelect={onSelect}
        />
      )}
      <SelectedPages key={selected.id} item={selected} />
    </Canvas>
  );
}

function SelectedPages({ item }: { item: Item }) {
  const t = useMessages().tools["pdf-compress"].ui;
  const state = usePdfPages(item.file);
  const problem = item.problem
    ? problemKey(item.problem)
    : state.status === "problem"
      ? state.problem === "protected"
        ? "password"
        : "broken"
      : null;
  if (problem) return <CanvasProblem icon={<FileWarningIcon />}>{t.problems[problem]}</CanvasProblem>;
  if (state.status !== "ready") {
    return (
      <CanvasPageGrid aria-busy>
        {Array.from({ length: 6 }, (_, index) => (
          <li key={index} className={index < 2 ? "aspect-[3/4] animate-pulse rounded-sm bg-muted" : "hidden aspect-[3/4] animate-pulse rounded-sm bg-muted @2xl/main:block"} />
        ))}
      </CanvasPageGrid>
    );
  }
  return <CanvasPages pages={state.pages} narrowRow />;
}

function TargetField({ target, invalid, onChange }: { target: Target; invalid: boolean; onChange: (target: Target) => void }) {
  const t = useMessages().tools["pdf-compress"].ui;
  return (
    <PanelGroup label={t.maxSize}>
      <div className="flex items-center gap-2">
        <NumberField label={t.maxSize} value={target.limit} onChange={(limit) => onChange({ ...target, limit })} aria-invalid={invalid} className="w-24" />
        <SegmentedControl
          aria-label={t.unit}
          value={target.unit}
          onValueChange={(unit) => onChange({ ...target, unit })}
          options={[
            { value: "KB", label: "KB" },
            { value: "MB", label: "MB" },
          ]}
        />
      </div>
    </PanelGroup>
  );
}

function LevelField({ level, onChange }: { level: CompressLevel; onChange: (level: CompressLevel) => void }) {
  const t = useMessages().tools["pdf-compress"].ui;
  const id = useId();
  return (
    <PanelGroup label={t.level} labelId={`${id}-level`}>
      <SegmentedControl
        aria-labelledby={`${id}-level`}
        aria-describedby={`${id}-hint`}
        value={level}
        onValueChange={onChange}
        options={[
          { value: "recommended", label: t.levels.recommended },
          { value: "strong", label: t.levels.strong },
        ]}
      />
      <p id={`${id}-hint`} className="text-sm text-pretty text-muted-foreground">
        {t.hints[level]}
      </p>
    </PanelGroup>
  );
}

type CompressResultProps = { lang: Lang; engine: Engine; items: Item[]; level: CompressLevel; limit: number | null; limitText: string };

function CompressResult({ lang, engine, items, level, limit, limitText }: CompressResultProps) {
  const t = useMessages().tools["pdf-compress"].ui;
  const waiting = items.filter((item) => !(level in item.results));
  const busy = waiting.length > 0;
  const progress = (items.length - waiting.length + (waiting.find((item) => item.progress !== undefined)?.progress ?? 0)) / Math.max(1, items.length);
  const done: Done[] = items.flatMap((item) => (level in item.results ? [{ ...item, result: item.results[level] ?? null }] : []));
  const compressed = done.filter((item): item is Done & { result: Uint8Array } => item.result !== null);
  const over = limit === null || busy ? 0 : overLimit(items.map(compressedOf), level, limit);
  const warning = over === 0 ? null : level === "strong" ? t.overAtMost(over, limitText) : t.over(over, limitText);

  function outputFile(item: Done) {
    return item.result ? new File([pdfBlob(item.result)], pdfName(item.file.name, t.suffix), { type: "application/pdf" }) : item.file;
  }

  async function download() {
    if (compressed.length === 1) {
      saveBlob(pdfBlob(compressed[0].result), pdfName(compressed[0].file.name, t.suffix));
      return;
    }
    const files = compressed.map((item) => ({ name: pdfName(item.file.name, t.suffix), blob: pdfBlob(item.result) }));
    saveBlob(await zipBlobs(files), t.zipName);
  }

  return (
    <PanelResult>
      <Outcome
        lang={lang}
        engine={engine}
        busy={busy}
        label={limit === null ? t.working : t.targetHint(limitText)}
        progress={progress}
        done={done}
        warning={warning}
      />
      <MainButton size="lg" className="w-full" disabled={busy || compressed.length === 0} onClick={download}>
        <DownloadIcon />
        {compressed.length > 1 ? t.downloadAll : t.download}
      </MainButton>
      {!busy && done.length > 0 && <ContinueWith className="w-full justify-center" files={() => done.map(outputFile)} />}
    </PanelResult>
  );
}

type OutcomeProps = { lang: Lang; engine: Engine; busy: boolean; label: string; progress: number; done: Done[]; warning: string | null };

function Outcome({ lang, engine, busy, label, progress, done, warning }: OutcomeProps) {
  const t = useMessages().tools["pdf-compress"].ui;
  const locale = useNumberLocale(lang);
  const sum = totals(done.map((item) => ({ before: item.file.size, after: item.result?.length ?? null })));
  let status: ReactNode = null;
  if (engine.model.state !== "ready") status = <PdfEngineStatus engine={engine} />;
  else if (busy) status = <JobProgress label={label} value={progress} />;
  return (
    <div className="grid min-h-11 content-center gap-2">
      {status}
      <div aria-live="polite" className="grid gap-0.5">
        {!busy && done.length > 0 && (
          <>
            <p className="text-[15px] font-medium tabular-nums">
              {formatBytes(sum.before, locale)} → {formatBytes(sum.after, locale)}
            </p>
            <p className="text-sm text-muted-foreground tabular-nums">
              {sum.after < sum.before ? t.saved(formatBytes(sum.before - sum.after, locale), savedPercent(sum.before, sum.after)) : t.nothingSaved}
            </p>
            {warning && <p className="mt-1 text-sm text-pretty text-destructive">{warning}</p>}
          </>
        )}
      </div>
    </div>
  );
}
