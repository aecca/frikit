import { useEffect, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, FileSpreadsheetIcon, FileWarningIcon, LoaderCircleIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { openPdf } from "~/lib/pdf";
import {
  buildPdfExcelBytes,
  type ColumnSensitivity,
  combineTables,
  extractTableFromPageItems,
  type PageTable,
  type PdfCellItem,
  tablesToCsv,
  tablesToTsv,
} from "./logic";

type ExtractedRaw = { page: number; items: PdfCellItem[] };
type State =
  | { status: "idle" }
  | { status: "reading"; file: File }
  | { status: "ready"; file: File; rawPages: ExtractedRaw[] }
  | { status: "problem"; file: File; reason: "unreadable" | "scanned" };

async function readPdfItems(file: File): Promise<ExtractedRaw[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await openPdf(bytes);
  try {
    const pages: ExtractedRaw[] = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const items: PdfCellItem[] = [];
      for (const raw of content.items) {
        if (!("str" in raw)) continue;
        const transform = raw.transform as number[];
        items.push({
          str: raw.str,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
          width: raw.width ?? 0,
          height: Math.abs(transform[3] ?? transform[0] ?? 10) || 10,
        });
      }
      pages.push({ page: i, items });
    }
    return pages;
  } finally {
    void doc.loadingTask.destroy();
  }
}

export default function PdfToExcel({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["pdf-to-excel"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [state, setState] = useState<State>({ status: "idle" });
  const [sensitivity, setSensitivity] = useState<ColumnSensitivity>("balanced");
  const [sheetMode, setSheetMode] = useState<"combined" | "per-page">("combined");
  const [firstRowHeader, setFirstRowHeader] = useState(true);
  const [selectedPage, setSelectedPage] = useState(0);

  async function openFiles(files: File[]) {
    const file = files[0];
    if (!file) return;
    setSelectedPage(0);
    setState({ status: "reading", file });
    try {
      const rawPages = await readPdfItems(file);
      const hasText = rawPages.some((p) => p.items.some((item) => item.str.trim().length > 0));
      if (!hasText) {
        setState({ status: "problem", file, reason: "scanned" });
        return;
      }
      setState({ status: "ready", file, rawPages });
    } catch {
      setState({ status: "problem", file, reason: "unreadable" });
    }
  }

  const tables: PageTable[] =
    state.status === "ready"
      ? state.rawPages
          .map((p) => ({ page: p.page, rows: extractTableFromPageItems(p.items, sensitivity) }))
          .filter((p) => p.rows.length > 0)
      : [];

  useEffect(() => {
    if (selectedPage >= tables.length && tables.length > 0) setSelectedPage(0);
  }, [selectedPage, tables.length]);

  if (state.status === "idle") {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="pdf" onFiles={(files) => void openFiles(files)} />
      </WorkspaceEmpty>
    );
  }

  const file = state.file;
  const activeRows =
    sheetMode === "combined" ? combineTables(tables) : (tables[selectedPage]?.rows ?? []);
  const previewRows = activeRows.slice(0, 120);
  const colCount = activeRows.reduce((max, row) => Math.max(max, row.length), 0);
  const totalRows = tables.reduce((sum, p) => sum + p.rows.length, 0);

  function downloadXlsx() {
    if (tables.length === 0) return;
    const bytes = buildPdfExcelBytes({
      pages: tables,
      mode: sheetMode,
      firstRowHeader,
      combinedName: t.combinedSheet,
      pageSheetName: t.pageSheet,
      columnLabel: t.column,
    });
    saveBlob(
      new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      `${baseName(file.name)}.xlsx`,
    );
  }

  function downloadCsv() {
    if (tables.length === 0) return;
    saveBlob(new Blob([`\uFEFF${tablesToCsv(tables)}`], { type: "text/csv;charset=utf-8" }), `${baseName(file.name)}.csv`);
  }

  const tsv = tables.length > 0 ? tablesToTsv(tables) : "";

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar
          title={file.name}
          meta={
            state.status === "ready"
              ? `${t.stats(totalRows, colCount)} · ${formatBytes(file.size, locale)}`
              : formatBytes(file.size, locale)
          }
        >
          <FileDrop lang={lang} kind="pdf" compact onFiles={(files) => void openFiles(files)} />
        </CanvasBar>

        {state.status === "reading" ? (
          <div className="grid min-h-60 flex-1 place-items-center text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <LoaderCircleIcon className="size-4 animate-spin" />
              {t.reading}
            </span>
          </div>
        ) : state.status === "problem" ? (
          <CanvasProblem icon={<FileWarningIcon />}>
            {state.reason === "scanned" ? t.scannedHint : t.unreadable}
          </CanvasProblem>
        ) : (
          <div className="grid flex-1 content-start gap-3">
            {sheetMode === "per-page" && tables.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {tables.map((entry, idx) => (
                  <Button
                    key={entry.page}
                    variant={idx === selectedPage ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedPage(idx)}
                  >
                    {t.pageSheet(entry.page)}
                  </Button>
                ))}
              </div>
            )}

            <div className="overflow-auto rounded-xl border bg-card max-h-[min(64dvh,38rem)]">
              <table className="w-full border-collapse text-xs">
                {firstRowHeader && previewRows.length > 0 && (
                  <thead className="sticky top-0 bg-muted/90 backdrop-blur">
                    <tr>
                      {previewRows[0].map((cell, cIdx) => (
                        <th key={`h-${cIdx}`} className="border-b border-r px-2.5 py-2 text-left font-semibold last:border-r-0">
                          {cell || t.column(cIdx + 1)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                )}
                <tbody>
                  {(firstRowHeader ? previewRows.slice(1) : previewRows).map((row, rIdx) => (
                    <tr key={`r-${rIdx}`} className="border-b last:border-b-0 hover:bg-muted/35">
                      {row.map((cell, cIdx) => (
                        <td key={`c-${cIdx}`} className="border-r px-2.5 py-1.5 align-top last:border-r-0">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {activeRows.length > previewRows.length && (
              <p className="text-xs text-muted-foreground tabular-nums">{t.previewCut(previewRows.length, activeRows.length)}</p>
            )}
          </div>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        <MemoryWarning neededMb={Math.max(60, Math.round((file.size / 1048576) * 4))} />
        <PanelGroup label={t.sensitivityLabel}>
          <SegmentedControl
            aria-label={t.sensitivityLabel}
            value={sensitivity}
            onValueChange={setSensitivity}
            options={[
              { value: "tight", label: t.sensitivities.tight },
              { value: "balanced", label: t.sensitivities.balanced },
              { value: "wide", label: t.sensitivities.wide },
            ]}
          />
          <p className="text-xs text-pretty text-muted-foreground">{t.sensitivityHint}</p>
        </PanelGroup>

        {tables.length > 1 && (
          <PanelGroup label={t.sheetsLabel}>
            <SegmentedControl
              aria-label={t.sheetsLabel}
              value={sheetMode}
              onValueChange={setSheetMode}
              options={[
                { value: "combined", label: t.sheetModes.combined },
                { value: "per-page", label: t.sheetModes["per-page"] },
              ]}
            />
          </PanelGroup>
        )}

        <Label className="flex w-fit items-center gap-2 text-sm font-normal">
          <Checkbox checked={firstRowHeader} onCheckedChange={(next) => setFirstRowHeader(next === true)} />
          {t.firstRowHeader}
        </Label>

        <PanelResult>
          <MainButton size="lg" className="w-full" disabled={tables.length === 0} onClick={downloadXlsx}>
            <FileSpreadsheetIcon />
            {t.downloadXlsx}
          </MainButton>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" disabled={tables.length === 0} onClick={downloadCsv}>
              <DownloadIcon />
              CSV
            </Button>
            {tsv && <CopyButton value={tsv} label={t.copyTable} />}
          </div>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
