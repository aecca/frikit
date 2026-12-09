import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { CopyButton } from "~/components/copy-button";
import { DataTable } from "~/components/data-table";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, FileScanIcon, FileSpreadsheetIcon, FileWarningIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { WorkingOver } from "~/components/pdf-workspace";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { handOff } from "~/lib/handoff";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineFailure, useEngineProgress, useEngineWorking, usePdfEngine } from "~/lib/mupdf/engine";
import type { LayoutPage } from "~/lib/mupdf/layout";
import type { PdfFault } from "~/lib/mupdf/types";
import { useNumberLocale } from "~/lib/numbers";
import { useSlow } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { type Found, findTables, headersOf, type Table } from "~/lib/pdf-tables/find";
import { toolById, toolHref } from "~/lib/registry";
import { type Names, previewRows, type SheetMode, tableCsv, tableTsv, workbook } from "./logic";

type Source = { id: string; file: File };
type Engine = ReturnType<typeof usePdfEngine>;
type Reading = { progress: number } | { problem: PdfFault } | { layouts: LayoutPage[] };
type Finding = { progress: number } | { failed: true } | { found: Found };
type Step = { label: string; value: number };

const xlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const skeleton = ["w-full", "w-11/12", "w-full", "w-10/12", "w-full", "w-9/12"];

function problemKey(fault: PdfFault) {
  return fault === "wrong-password" ? "password" : fault;
}

export default function PdfToExcel({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<Source | null>(null);
  const engine = usePdfEngine(source !== null);

  function choose(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="pdf" onFiles={choose} />
      </WorkspaceEmpty>
    );
  }
  return <Extractor key={source.id} lang={lang} file={source.file} engine={engine} onFiles={choose} />;
}

function useLayouts(file: File, engine: Engine) {
  const ready = engine.model.state === "ready";
  const [reading, setReading] = useState<Reading>({ progress: 0 });

  useEffect(() => {
    const pdf = engine.engine.current;
    if (!ready || !pdf) return;
    let cancelled = false;
    pdf
      .layout(file, (progress) => {
        if (!cancelled) setReading({ progress });
      })
      .then(
        (layouts) => {
          if (!cancelled) setReading({ layouts });
        },
        (error: unknown) => {
          if (!cancelled) setReading({ problem: faultOf(error) });
        },
      );
    return () => {
      cancelled = true;
    };
  }, [ready, engine.engine, file]);

  return reading;
}

function useTables(layouts: LayoutPage[] | null, locale: string) {
  const [finding, setFinding] = useState<Finding>({ progress: 0 });

  useEffect(() => {
    if (!layouts) return;
    let cancelled = false;
    const pause = () => new Promise<void>((resolve, reject) => setTimeout(() => (cancelled ? reject(new Error("cancelled")) : resolve()), 0));
    setFinding({ progress: 0 });
    findTables(
      layouts,
      locale,
      (progress) => {
        if (!cancelled) setFinding({ progress });
      },
      pause,
    ).then(
      (found) => {
        if (!cancelled) setFinding({ found });
      },
      () => {
        if (!cancelled) setFinding({ failed: true });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [layouts, locale]);

  return finding;
}

function pageList(pages: number[], lang: Lang) {
  return new Intl.ListFormat(lang, { type: "conjunction" }).format(pages.map((page) => String(page + 1)));
}

function Extractor({ lang, file, engine, onFiles }: { lang: Lang; file: File; engine: Engine; onFiles: (files: File[]) => void }) {
  const texts = useMessages().tools["pdf-to-excel"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const reading = useLayouts(file, engine);
  const layouts = "layouts" in reading ? reading.layouts : null;
  const finding = useTables(layouts, locale);
  const found = layouts && "found" in finding ? finding.found : null;
  const [active, setActive] = useState(0);
  const [excluded, setExcluded] = useState<ReadonlySet<number>>(() => new Set());
  const [mode, setMode] = useState<SheetMode>("sheets");
  const shown = found ? Math.min(active, Math.max(0, found.tables.length - 1)) : 0;
  const scanned = found !== null && found.pages > 0 && found.textless.length === found.pages;
  const problem =
    "problem" in reading
      ? t.problems[problemKey(reading.problem)]
      : layouts && "failed" in finding
        ? t.problems.failed
        : scanned
          ? t.scanned
          : found && found.tables.length === 0
            ? t.noTables
            : null;
  const meta = ["PDF → Excel", layouts ? t.pages(layouts.length) : null, found && found.tables.length > 0 ? t.tableCount(found.tables.length) : null, formatBytes(file.size, locale)]
    .filter(Boolean)
    .join(" · ");
  const progress = engine.model.state !== "ready" ? null : !layouts ? ("progress" in reading ? { label: t.reading, value: reading.progress } : null) : "progress" in finding ? { label: t.finding, value: finding.progress } : null;

  return (
    <Workspace>
      <Canvas aria-label={file.name} className={problem ? "@2xl/main:col-span-2" : undefined}>
        <CanvasBar title={file.name} meta={meta}>
          <FileDrop lang={lang} kind="pdf" compact onFiles={onFiles} />
        </CanvasBar>
        {problem ? (
          <div className="grid justify-items-center pb-12">
            <CanvasProblem icon={scanned ? <FileScanIcon /> : <FileWarningIcon />}>{problem}</CanvasProblem>
            {found && found.textless.length > 0 && (
              <div className="-mt-12 grid justify-items-center gap-4">
                {!scanned && <p className="max-w-sm text-center text-sm text-pretty text-muted-foreground">{t.textless(pageList(found.textless, lang), found.textless.length)}</p>}
                <OcrButton lang={lang} file={file} />
              </div>
            )}
          </div>
        ) : found ? (
          <Tables lang={lang} found={found} active={shown} onActive={setActive} />
        ) : (
          <TablesLoading engine={engine} step={progress} />
        )}
      </Canvas>
      {!problem && (
        <Panel aria-label={texts.name}>
          <MemoryWarning neededMb={Math.max(80, Math.round((file.size / 1048576) * 6))} />
          <PdfEngineFailure engine={engine} />
          <Downloads
            lang={lang}
            file={file}
            engine={engine}
            step={found ? null : progress}
            found={found}
            active={shown}
            excluded={excluded}
            onExcluded={setExcluded}
            mode={mode}
            onMode={setMode}
          />
        </Panel>
      )}
    </Workspace>
  );
}

function TablesLoading({ engine, step }: { engine: Engine; step: Step | null }) {
  const loading = useEngineWorking(engine);
  const late = useSlow(step !== null);
  return (
    <WorkingOver working={late && step ? <Working title={step.label} value={step.value} /> : loading}>
      <div aria-busy className="grid gap-3 rounded-xl border p-4">
        {skeleton.map((width, index) => (
          <div key={index} className={`h-3 animate-pulse rounded-full bg-muted motion-reduce:animate-none ${width}`} />
        ))}
      </div>
    </WorkingOver>
  );
}

function OcrButton({ lang, file }: { lang: Lang; file: File }) {
  const messages = useMessages();
  const navigate = useNavigate();
  const t = messages.tools["pdf-to-excel"].ui;
  return (
    <Button
      variant="outline"
      className="w-fit"
      onClick={() => {
        handOff([file]);
        navigate(toolHref(toolById("pdf-ocr"), lang), { viewTransition: true });
      }}
    >
      <FileScanIcon />
      {t.toOcr(messages.tools["pdf-ocr"].name)}
    </Button>
  );
}

function useNames(): Names {
  const t = useMessages().tools["pdf-to-excel"].ui;
  return useMemo(() => ({ table: t.table, all: t.allTables, column: t.column }), [t]);
}

function Tables({ lang, found, active, onActive }: { lang: Lang; found: Found; active: number; onActive: (index: number) => void }) {
  const t = useMessages().tools["pdf-to-excel"].ui;
  const locale = useNumberLocale(lang);
  const names = useNames();
  const table = found.tables[active];
  const headers = useMemo(() => headersOf(table, names), [table, names]);
  const rows = useMemo(() => previewRows(table, locale), [table, locale]);
  const first = Math.min(...table.pages) + 1;
  const last = Math.max(...table.pages) + 1;

  return (
    <div className="grid min-h-0 content-start gap-3">
      {found.tables.length > 1 && (
        <div role="tablist" aria-label={t.tables} className="flex flex-wrap gap-1.5">
          {found.tables.map((item, index) => (
            <Button
              key={`${item.pages[0]}-${index}`}
              variant={index === active ? "default" : "outline"}
              size="sm"
              role="tab"
              aria-selected={index === active}
              onClick={() => onActive(index)}
            >
              {t.table(index + 1)}
            </Button>
          ))}
        </div>
      )}
      <p className="text-sm text-muted-foreground tabular-nums">
        {t.pageSpan(first, last)} · {t.size(table.rows.length, headers.length)}
      </p>
      <DataTable key={active} headers={headers} rows={rows} label={t.table(active + 1)} className="max-h-(--stage-h) min-h-0" />
    </div>
  );
}

function Downloads({
  lang,
  file,
  engine,
  step,
  found,
  active,
  excluded,
  onExcluded,
  mode,
  onMode,
}: {
  lang: Lang;
  file: File;
  engine: Engine;
  step: Step | null;
  found: Found | null;
  active: number;
  excluded: ReadonlySet<number>;
  onExcluded: (excluded: ReadonlySet<number>) => void;
  mode: SheetMode;
  onMode: (mode: SheetMode) => void;
}) {
  const t = useMessages().tools["pdf-to-excel"].ui;
  const locale = useNumberLocale(lang);
  const names = useNames();
  const table: Table | undefined = found?.tables[active];
  const tsv = useMemo(() => (table ? tableTsv(table, names, locale) : ""), [table, names, locale]);
  const tables = found?.tables ?? [];
  const picked = tables.flatMap((item, index) => (excluded.has(index) ? [] : [{ table: item, number: index + 1 }]));
  const several = tables.length > 1;
  const base = baseName(file.name);
  const loading = useEngineProgress(engine);
  const working = loading ?? (step ? { title: step.label, value: step.value } : null);

  function downloadXlsx() {
    saveBlob(new Blob([workbook(picked, mode, names) as Uint8Array<ArrayBuffer>], { type: xlsxType }), `${base}.xlsx`);
  }

  function downloadCsv() {
    if (!table) return;
    saveBlob(new Blob([tableCsv(table, names)], { type: "text/csv;charset=utf-8" }), several ? `${base}-${t.fileTable}-${active + 1}.csv` : `${base}.csv`);
  }

  function include(index: number, checked: boolean) {
    const next = new Set(excluded);
    if (checked) next.delete(index);
    else next.add(index);
    onExcluded(next);
  }

  return (
    <>
      {several && (
        <PanelGroup label={t.include}>
          <div className="grid gap-2.5">
            {tables.map((item, index) => (
              <Label key={`${item.pages[0]}-${index}`} className="flex items-center gap-2 text-sm font-normal">
                <Checkbox checked={!excluded.has(index)} onCheckedChange={(checked) => include(index, checked === true)} />
                <span className="min-w-0 truncate">{t.table(index + 1)}</span>
                <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">{t.rows(item.rows.length)}</span>
              </Label>
            ))}
          </div>
        </PanelGroup>
      )}
      {picked.length > 1 && (
        <PanelGroup label={t.sheetsLabel}>
          <SegmentedControl
            aria-label={t.sheetsLabel}
            value={mode}
            onValueChange={onMode}
            options={[
              { value: "sheets", label: t.sheetModes.sheets },
              { value: "single", label: t.sheetModes.single },
            ]}
          />
        </PanelGroup>
      )}
      {found && found.textless.length > 0 && (
        <div className="grid gap-2.5">
          <p className="text-sm text-pretty text-muted-foreground">{t.textless(pageList(found.textless, lang), found.textless.length)}</p>
          <OcrButton lang={lang} file={file} />
        </div>
      )}
      <PanelResult className={several || (found && found.textless.length > 0) ? undefined : "border-t-0 pt-0"}>
        {working ? (
          <WorkingButton className="w-full" label={working.title} value={working.value} />
        ) : (
          <MainButton size="lg" className="w-full" disabled={picked.length === 0} onClick={downloadXlsx}>
            <FileSpreadsheetIcon />
            {t.downloadXlsx}
          </MainButton>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" disabled={!table} onClick={downloadCsv}>
            <DownloadIcon />
            {several ? t.csvOf(active + 1) : t.downloadCsv}
          </Button>
          <CopyButton value={tsv} label={several ? t.copyOf(active + 1) : t.copyTable} />
        </div>
      </PanelResult>
    </>
  );
}
