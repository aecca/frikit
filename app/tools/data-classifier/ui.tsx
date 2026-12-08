import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { DownloadIcon, FileScanIcon, FileSpreadsheetIcon, FileWarningIcon, PlusIcon, TagsIcon, Trash2Icon } from "~/components/icons";
import { JobProgress } from "~/components/job-progress";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { SavedNote } from "~/components/saved-note";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { fileAccept, isKind } from "~/lib/file-kinds";
import { baseName, formatBytes } from "~/lib/files";
import { handOff, takeAllFiles } from "~/lib/handoff";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import type { LayoutPage } from "~/lib/mupdf/layout";
import type { PdfFault } from "~/lib/mupdf/types";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { toolById, toolHref } from "~/lib/registry";
import { storedValue } from "~/lib/stored";
import {
  classifyRows,
  type ClassifyRule,
  defaultRules,
  exportClassifiedCsv,
  exportClassifiedXlsx,
  parseClassifierFile,
  readRules,
  sampleCsv,
} from "./logic";
import type { Statement, Statements } from "./statement";

type Engine = ReturnType<typeof usePdfEngine>;
type Reading = { progress: number } | { problem: PdfFault } | { layouts: LayoutPage[] };
type Finding = { progress: number } | { failed: true } | { found: Statements };
type Opened = { id: string; file: File };
type Picking = { tables: Statement[]; active: number; textless: number[] };
type Loaded = { headers: string[]; rows: string[][]; textCol?: number; amountCol?: number | null };

const accept = `.csv,.tsv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,${fileAccept.pdf}`;
const barColors = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--brand)"];
const savedRules = storedValue<ClassifyRule[] | null>("frikit:data-classifier", readRules, null);
const skeleton = ["w-full", "w-11/12", "w-full", "w-10/12", "w-full", "w-9/12"];

function problemKey(fault: PdfFault) {
  return fault === "wrong-password" ? "password" : fault;
}

function pageList(pages: number[], lang: Lang) {
  return new Intl.ListFormat(lang, { type: "conjunction" }).format(pages.map((page) => String(page + 1)));
}

function changeRules(change: (rules: ClassifyRule[]) => ClassifyRule[]) {
  savedRules.set(change(savedRules.get() ?? defaultRules));
}

export default function DataClassifier({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["data-classifier"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [fileName, setFileName] = useState<string | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [textCol, setTextCol] = useState(0);
  const [amountCol, setAmountCol] = useState<number | null>(null);
  const rules = savedRules.use() ?? defaultRules;
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [pdf, setPdf] = useState<Opened | null>(null);
  const [picking, setPicking] = useState<Picking | null>(null);

  function loadTable(nextName: string, parsed: Loaded) {
    setFileName(nextName);
    setHeaders(parsed.headers);
    setRows(parsed.rows);
    setOverrides({});
    if (parsed.textCol !== undefined) {
      setTextCol(parsed.textCol);
      setAmountCol(parsed.amountCol ?? null);
      return;
    }
    const textGuess = parsed.headers.findIndex((h) => /concept|descrip|detalle|nombre|item|merchant|text/i.test(h));
    setTextCol(textGuess >= 0 ? textGuess : Math.min(1, Math.max(0, parsed.headers.length - 1)));
    const amountGuess = parsed.headers.findIndex((h) => /monto|total|importe|amount|valor|precio|saldo/i.test(h));
    setAmountCol(amountGuess >= 0 ? amountGuess : null);
  }

  const openFiles = useEffectEvent(async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (isKind(file, "pdf")) {
      setPdf({ id: crypto.randomUUID(), file });
      setPicking(null);
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const parsed = parseClassifierFile(bytes, file.name);
    if (parsed.headers.length === 0) return;
    setPdf(null);
    setPicking(null);
    loadTable(file.name, parsed);
  });

  useEffect(() => {
    const handed = takeAllFiles();
    if (handed.length > 0) void openFiles(handed);
  }, []);

  function loadSample() {
    setPdf(null);
    setPicking(null);
    loadTable("gastos-ejemplo.csv", parseClassifierFile(new TextEncoder().encode(sampleCsv), "gastos-ejemplo.csv"));
  }

  function readPdf(found: Statements) {
    if (!pdf) return;
    setPicking({ tables: found.tables, active: found.main, textless: found.textless });
    loadTable(pdf.file.name, found.tables[found.main]);
  }

  function pickTable(index: number) {
    if (!pdf || !picking) return;
    setPicking({ ...picking, active: index });
    loadTable(pdf.file.name, picking.tables[index]);
  }

  const result = useMemo(
    () =>
      classifyRows({
        rows,
        textCol,
        amountCol,
        rules,
        overrides,
        uncategorized: t.uncategorized,
      }),
    [rows, textCol, amountCol, rules, overrides, t.uncategorized],
  );

  if (pdf && !picking) {
    return <StatementReader key={pdf.id} lang={lang} file={pdf.file} onRead={readPdf} onFiles={(files) => void openFiles(files)} />;
  }

  if (!fileName) {
    return (
      <WorkspaceEmpty className="gap-4">
        <FileInput accept={accept} value={[]} onValueChange={(files) => void openFiles(files)}>
          <FileInputDropzone
            target="document"
            className="grid justify-items-center gap-5 rounded-xl border border-dashed border-input bg-card px-6 py-14 text-center transition-colors data-dragging:border-foreground/30 data-dragging:bg-accent"
          >
            <TagsIcon aria-hidden className="size-8 stroke-[1.5] text-muted-foreground" />
            <div className="grid gap-1">
              <p className="text-[17px] font-medium text-balance">{t.dropTitle}</p>
              <p className="text-sm text-muted-foreground">{t.dropHint}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <FileInputTrigger className={buttonVariants({ size: "lg" })}>{t.choose}</FileInputTrigger>
              <Button variant="outline" size="lg" onClick={loadSample}>
                {t.loadSample}
              </Button>
            </div>
          </FileInputDropzone>
        </FileInput>
      </WorkspaceEmpty>
    );
  }

  const allCategories = [...new Set([...rules.map((r) => r.category.trim()).filter(Boolean), t.uncategorized])];
  const maxBar = Math.max(1, ...result.summary.map((s) => (amountCol !== null ? Math.abs(s.sum) : s.count)));

  function downloadXlsx() {
    const bytes = exportClassifiedXlsx({
      headers,
      rows,
      result,
      amountCol,
      labels: {
        categoryCol: t.categoryCol,
        dataSheet: t.dataSheet,
        summarySheet: t.summarySheet,
        countCol: t.countCol,
        sumCol: t.sumCol,
        shareCol: "%",
      },
    });
    saveBlob(
      new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      `${baseName(fileName ?? "datos")}-clasificado.xlsx`,
    );
  }

  function downloadCsv() {
    const csv = exportClassifiedCsv(headers, rows, result.categories, t.categoryCol);
    saveBlob(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }), `${baseName(fileName ?? "datos")}-clasificado.csv`);
  }

  return (
    <Workspace>
      <Canvas aria-label={fileName} className="gap-4">
        <CanvasBar title={fileName} meta={t.stats(rows.length, result.summary.length)}>
          <FileInput accept={accept} value={[]} onValueChange={(files) => void openFiles(files)}>
            <FileInputTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>{t.otherFile}</FileInputTrigger>
          </FileInput>
        </CanvasBar>

        {picking && picking.tables.length > 1 && (
          <div role="tablist" aria-label={t.tables} className="flex flex-wrap gap-1.5">
            {picking.tables.map((_, index) => (
              <Button
                key={index}
                variant={index === picking.active ? "default" : "outline"}
                size="sm"
                role="tab"
                aria-selected={index === picking.active}
                onClick={() => pickTable(index)}
              >
                {t.table(index + 1)}
              </Button>
            ))}
          </div>
        )}

        <section aria-label={t.summaryTitle} className="grid gap-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">{t.summaryTitle}</h2>
            {amountCol !== null && (
              <span className="text-sm font-semibold tabular-nums">
                {t.totalLabel}: {formatNumber(result.totalSum, locale, 2)}
              </span>
            )}
          </div>
          <div className="grid gap-2">
            {result.summary.map((item, idx) => {
              const value = amountCol !== null ? Math.abs(item.sum) : item.count;
              const widthPct = Math.max(2, (value / maxBar) * 100);
              return (
                <div key={item.category} className="grid gap-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{item.category}</span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      {item.count} {t.rowsUnit}
                      {amountCol !== null ? ` · ${formatNumber(item.sum, locale, 2)}` : ""} · {item.percent.toFixed(1)}%
                    </span>
                  </div>
                  <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
                    <rect x="0" y="0" width={widthPct} height="4" rx="2" fill={barColors[idx % barColors.length]} />
                  </svg>
                </div>
              );
            })}
          </div>
        </section>

        <div tabIndex={0} role="region" aria-label={fileName} className="max-h-[min(50dvh,28rem)] overflow-auto rounded-xl border bg-card">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">
              <tr>
                {headers.map((header, idx) => (
                  <th key={`h-${idx}`} className="border-r px-3 py-2 text-left font-medium">
                    {header}
                  </th>
                ))}
                <th className="px-3 py-2 text-left font-medium">{t.categoryCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.slice(0, 120).map((row, rIdx) => (
                <tr key={`r-${rIdx}`} className="hover:bg-muted/30">
                  {row.map((cell, cIdx) => (
                    <td key={`c-${cIdx}`} className="border-r px-3 py-1.5">
                      {cell}
                    </td>
                  ))}
                  <td className="px-2 py-1">
                    <select
                      aria-label={`${t.categoryCol} ${rIdx + 1}`}
                      value={result.categories[rIdx]}
                      onChange={(e) => setOverrides((prev) => ({ ...prev, [rIdx]: e.target.value }))}
                      className="h-7 rounded border border-transparent bg-transparent px-1.5 text-xs font-medium transition-colors hover:border-border focus:border-ring focus:bg-background focus:outline-none"
                    >
                      {allCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.columnsLabel}>
          <div className="grid gap-2.5">
            <div className="grid gap-1">
              <Label className="text-xs font-normal text-muted-foreground">{t.textColumn}</Label>
              <Select
                items={headers.map((h, i) => ({ value: String(i), label: h }))}
                value={String(textCol)}
                onValueChange={(v) => v !== null && setTextCol(Number(v))}
              >
                <SelectTrigger className="w-full [contain:inline-size]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {headers.map((h, i) => (
                    <SelectItem key={`tc-${i}`} value={String(i)}>
                      {h}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1">
              <Label className="text-xs font-normal text-muted-foreground">{t.amountColumn}</Label>
              <Select
                items={[{ value: "none", label: t.noAmount }, ...headers.map((h, i) => ({ value: String(i), label: h }))]}
                value={amountCol === null ? "none" : String(amountCol)}
                onValueChange={(v) => setAmountCol(!v || v === "none" ? null : Number(v))}
              >
                <SelectTrigger className="w-full [contain:inline-size]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t.noAmount}</SelectItem>
                  {headers.map((h, i) => (
                    <SelectItem key={`ac-${i}`} value={String(i)}>
                      {h}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </PanelGroup>

        <PanelGroup label={t.rulesLabel}>
          <div className="grid max-h-64 gap-2 overflow-y-auto pr-1">
            {rules.map((rule) => (
              <div key={rule.id} className="grid gap-1.5 rounded-lg border bg-background p-2">
                <div className="flex items-center gap-1.5">
                  <Input
                    value={rule.category}
                    placeholder={t.categoryPlaceholder}
                    onChange={(e) =>
                      changeRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, category: e.target.value } : r)))
                    }
                    className="h-8 text-xs font-medium"
                  />
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={t.removeRule}
                    onClick={() => changeRules((prev) => prev.filter((r) => r.id !== rule.id))}
                  >
                    <Trash2Icon className="size-3.5" />
                  </Button>
                </div>
                <Input
                  value={rule.patterns}
                  placeholder={t.patternsPlaceholder}
                  onChange={(e) =>
                    changeRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, patterns: e.target.value } : r)))
                  }
                  className="h-8 font-mono text-xs"
                />
              </div>
            ))}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => changeRules((prev) => [...prev, { id: crypto.randomUUID(), category: "", patterns: "" }])}
          >
            <PlusIcon />
            {t.addRule}
          </Button>
          <SavedNote saved={t.savedHere} unsaved={t.notSaved} manage={t.manage} />
        </PanelGroup>

        {pdf && picking && picking.textless.length > 0 && (
          <div className="grid gap-2.5">
            <p className="text-sm text-pretty text-muted-foreground">{t.textless(pageList(picking.textless, lang), picking.textless.length)}</p>
            <OcrButton lang={lang} file={pdf.file} />
          </div>
        )}

        <PanelResult>
          <MainButton size="lg" className="w-full" onClick={downloadXlsx}>
            <FileSpreadsheetIcon />
            {t.downloadXlsx}
          </MainButton>
          <Button variant="outline" size="sm" className="w-full" onClick={downloadCsv}>
            <DownloadIcon />
            CSV
          </Button>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function OcrButton({ lang, file }: { lang: Lang; file: File }) {
  const messages = useMessages();
  const navigate = useNavigate();
  const t = messages.tools["data-classifier"].ui;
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

function useStatements(layouts: LayoutPage[] | null, locale: string, names: { column: (number: number) => string }) {
  const [finding, setFinding] = useState<Finding>({ progress: 0 });

  useEffect(() => {
    if (!layouts) return;
    let cancelled = false;
    const pause = () => new Promise<void>((resolve, reject) => setTimeout(() => (cancelled ? reject(new Error("cancelled")) : resolve()), 0));
    const progress = (value: number) => {
      if (!cancelled) setFinding({ progress: value });
    };
    setFinding({ progress: 0 });
    import("./statement")
      .then(({ readStatements }) => readStatements(layouts, locale, names, progress, pause))
      .then(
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
  }, [layouts, locale, names]);

  return finding;
}

function StatementReader({ lang, file, onRead, onFiles }: { lang: Lang; file: File; onRead: (found: Statements) => void; onFiles: (files: File[]) => void }) {
  const t = useMessages().tools["data-classifier"].ui;
  const locale = useNumberLocale(lang);
  const engine = usePdfEngine(true);
  const reading = useLayouts(file, engine);
  const layouts = "layouts" in reading ? reading.layouts : null;
  const finding = useStatements(layouts, locale, t);
  const found = layouts && "found" in finding ? finding.found : null;
  const settle = useEffectEvent(onRead);

  useEffect(() => {
    if (found && found.tables.length > 0) settle(found);
  }, [found]);

  const problem =
    "problem" in reading
      ? t.problems[problemKey(reading.problem)]
      : layouts && "failed" in finding
        ? t.problems.failed
        : found?.scanned
          ? t.scanned
          : found && found.tables.length === 0
            ? t.noTables
            : null;
  const progress = !layouts ? ("progress" in reading ? { label: t.reading, value: reading.progress } : null) : "progress" in finding ? { label: t.finding, value: finding.progress } : null;

  return (
    <Workspace>
      <Canvas aria-label={file.name} className="@2xl/main:col-span-2">
        <CanvasBar title={file.name} meta={formatBytes(file.size, locale)}>
          <FileInput accept={accept} value={[]} onValueChange={(files) => onFiles(files)}>
            <FileInputTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>{t.otherFile}</FileInputTrigger>
          </FileInput>
        </CanvasBar>
        {problem ? (
          <div className="grid justify-items-center pb-12">
            <CanvasProblem icon={found?.scanned ? <FileScanIcon /> : <FileWarningIcon />}>{problem}</CanvasProblem>
            {found && found.textless.length > 0 && (
              <div className="-mt-12 grid justify-items-center gap-4">
                {!found.scanned && <p className="max-w-sm text-center text-sm text-pretty text-muted-foreground">{t.textless(pageList(found.textless, lang), found.textless.length)}</p>}
                <OcrButton lang={lang} file={file} />
              </div>
            )}
          </div>
        ) : (
          <div className="grid content-start gap-5">
            <MemoryWarning neededMb={Math.max(80, Math.round((file.size / 1048576) * 6))} />
            <PdfEngineStatus engine={engine} />
            {engine.model.state === "ready" && progress && <JobProgress label={progress.label} value={progress.value} />}
            <div aria-busy className="grid gap-3 rounded-xl border p-4">
              {skeleton.map((width, index) => (
                <div key={index} className={`h-3 animate-pulse rounded-full bg-muted ${width}`} />
              ))}
            </div>
          </div>
        )}
      </Canvas>
    </Workspace>
  );
}
