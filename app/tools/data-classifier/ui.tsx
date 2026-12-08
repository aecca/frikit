import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { DownloadIcon, FileSpreadsheetIcon, PlusIcon, TagsIcon, Trash2Icon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { SavedNote } from "~/components/saved-note";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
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

const accept = ".csv,.tsv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const barColors = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--brand)"];
const savedRules = storedValue<ClassifyRule[] | null>("frikit:data-classifier", readRules, null);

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

  function loadTable(nextName: string, parsed: { headers: string[]; rows: string[][] }) {
    setFileName(nextName);
    setHeaders(parsed.headers);
    setRows(parsed.rows);
    setOverrides({});
    const textGuess = parsed.headers.findIndex((h) => /concept|descrip|detalle|nombre|item|merchant|text/i.test(h));
    setTextCol(textGuess >= 0 ? textGuess : Math.min(1, Math.max(0, parsed.headers.length - 1)));
    const amountGuess = parsed.headers.findIndex((h) => /monto|total|importe|amount|valor|precio|saldo/i.test(h));
    setAmountCol(amountGuess >= 0 ? amountGuess : null);
  }

  const openFiles = useEffectEvent(async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const parsed = parseClassifierFile(bytes, file.name);
    if (parsed.headers.length > 0) loadTable(file.name, parsed);
  });

  useEffect(() => {
    const handed = takeAllFiles();
    if (handed.length > 0) void openFiles(handed);
  }, []);

  function loadSample() {
    loadTable("gastos-ejemplo.csv", parseClassifierFile(new TextEncoder().encode(sampleCsv), "gastos-ejemplo.csv"));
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

        {/* Visual Summary & SVG Bar Chart */}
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

        {/* Classified Table Preview with per-row manual override */}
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
