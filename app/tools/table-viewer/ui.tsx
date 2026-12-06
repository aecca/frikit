import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon, DownloadIcon, FileSpreadsheetIcon, SearchIcon, XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { keyed } from "~/lib/keys";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  exportTableCsv,
  exportTableJson,
  exportTableXlsx,
  parseTableBytes,
  type SortState,
  splitHeader,
  type TableData,
  transformRows,
} from "./logic";

const maxRenderedRows = 250;
const accept = ".xlsx,.csv,.tsv,.txt,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export default function TableViewer({ lang }: { lang: Lang }) {
  const t = useMessages().tools["table-viewer"].ui;
  const locale = useNumberLocale(lang);
  const [source, setSource] = useState<{ name: string; size: number; data: TableData } | null>(null);
  const [problem, setProblem] = useState(false);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [hasHeader, setHasHeader] = useState(true);
  const [query, setQuery] = useState("");
  const [dedupe, setDedupe] = useState(false);
  const [dropEmpty, setDropEmpty] = useState(true);
  const [sort, setSort] = useState<SortState>(null);

  async function openFile(files: File[]) {
    const file = files[0];
    if (!file) return;
    setProblem(false);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const data = parseTableBytes(bytes, file.name);
      if (data.sheets.length === 0 || data.sheets.every((s) => s.rows.length === 0)) {
        setProblem(true);
        return;
      }
      setSource({ name: file.name, size: file.size, data });
      setSheetIndex(0);
      setQuery("");
      setDedupe(false);
      setSort(null);
    } catch {
      setProblem(true);
    }
  }

  const receiveHanded = useEffectEvent((files: File[]) => {
    void openFile(files);
  });

  useEffect(() => {
    const handed = takeAllFiles();
    if (handed.length > 0) receiveHanded(handed);
  }, []);

  const sheet = source?.data.sheets[sheetIndex] ?? source?.data.sheets[0];

  const { headers, body } = useMemo(
    () => (sheet ? splitHeader(sheet.rows, hasHeader, t.columnFallback) : { headers: [], body: [] }),
    [sheet, hasHeader, t.columnFallback],
  );

  const result = useMemo(
    () => transformRows({ body, query, dedupe, dropEmpty, sort }),
    [body, query, dedupe, dropEmpty, sort],
  );

  function toggleSort(column: number) {
    setSort((current) => {
      if (!current || current.column !== column) return { column, direction: "asc" };
      if (current.direction === "asc") return { column, direction: "desc" };
      return null;
    });
  }

  const showCount = (n: number) => formatNumber(n, locale);

  if (!source) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileInput accept={accept} value={[]} onValueChange={openFile}>
          <FileInputDropzone
            target="document"
            pasteTarget="document"
            className="grid justify-items-center gap-5 rounded-xl border border-dashed border-input bg-card px-6 py-14 text-center transition-colors data-dragging:border-foreground/30 data-dragging:bg-accent"
          >
            <FileSpreadsheetIcon aria-hidden className="size-8 stroke-[1.5] text-muted-foreground" />
            <div className="grid gap-1">
              <p className="text-[17px] font-medium text-balance">{t.dropTitle}</p>
              <p className="text-sm text-muted-foreground">{t.dropHint}</p>
            </div>
            <FileInputTrigger className={buttonVariants({ size: "lg" })}>{t.choose}</FileInputTrigger>
          </FileInputDropzone>
        </FileInput>
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {t.unreadable}
          </p>
        )}
      </WorkspaceEmpty>
    );
  }

  const shownRows = result.rows.slice(0, maxRenderedRows);
  const exportBase = baseName(source.name);

  return (
    <Workspace>
      <Canvas aria-label={source.name}>
        <CanvasBar
          title={source.name}
          meta={`${t.summary(result.rows.length, headers.length, showCount)} · ${formatBytes(source.size, locale)}${
            result.removedDupes > 0 ? ` · ${t.dupesRemoved(result.removedDupes, showCount)}` : ""
          }`}
        >
          <FileInput accept={accept} value={[]} onValueChange={openFile}>
            <FileInputTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>{t.otherFile}</FileInputTrigger>
          </FileInput>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t.clear}
            onClick={() => {
              setSource(null);
              setProblem(false);
            }}
          >
            <XIcon />
          </Button>
        </CanvasBar>

        {source.data.sheets.length > 1 && (
          <div role="tablist" aria-label={t.sheets} className="flex flex-wrap gap-1.5">
            {keyed(source.data.sheets, (item) => item.name).map(({ key, item: tab }, index) => (
              <Button
                key={key}
                variant={index === sheetIndex ? "default" : "outline"}
                size="sm"
                role="tab"
                aria-selected={index === sheetIndex}
                onClick={() => {
                  setSheetIndex(index);
                  setSort(null);
                }}
              >
                {tab.name}
              </Button>
            ))}
          </div>
        )}

        <div className="max-h-[38rem] flex-1 overflow-auto rounded-xl border bg-card">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 border-b bg-side">
              <tr>
                <th className="w-12 border-r px-2.5 py-2 text-right text-xs font-medium text-muted-foreground tabular-nums">#</th>
                {keyed(headers, (header) => header).map(({ key, item: header }, index) => {
                  const sorted = sort?.column === index ? sort.direction : null;
                  return (
                    <th key={key} className="border-r px-3 py-2 font-medium last:border-r-0">
                      <button
                        type="button"
                        onClick={() => toggleSort(index)}
                        className="flex w-full items-center gap-1.5 text-left whitespace-nowrap hover:text-brand"
                      >
                        <span className="truncate">{header}</span>
                        {sorted === "asc" ? (
                          <ArrowUpIcon className="size-3.5 shrink-0 text-brand" />
                        ) : sorted === "desc" ? (
                          <ArrowDownIcon className="size-3.5 shrink-0 text-brand" />
                        ) : (
                          <ArrowUpDownIcon className="size-3.5 shrink-0 text-muted-foreground/50" />
                        )}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y">
              {shownRows.length === 0 ? (
                <tr>
                  <td colSpan={headers.length + 1} className="px-4 py-8 text-center text-muted-foreground">
                    {t.noRows}
                  </td>
                </tr>
              ) : (
                shownRows.map((row, rowIndex) => (
                  <tr key={rowIndex} className="hover:bg-muted/40">
                    <td className="border-r px-2.5 py-1.5 text-right text-xs text-muted-foreground tabular-nums">{rowIndex + 1}</td>
                    {headers.map((_, colIndex) => (
                      <td key={colIndex} className="max-w-72 truncate border-r px-3 py-1.5 last:border-r-0" title={row[colIndex]}>
                        {row[colIndex]}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {result.rows.length > maxRenderedRows && (
          <p className="text-xs text-muted-foreground tabular-nums">
            {t.truncated(showCount(maxRenderedRows), showCount(result.rows.length))}
          </p>
        )}
      </Canvas>
      <Panel aria-label={t.filter}>
        <PanelGroup label={t.filter}>
          <div className="relative">
            <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t.filter}
              aria-label={t.filter}
              className="pl-9"
            />
          </div>
          <div className="grid gap-2.5 pt-1">
            <Label className="flex items-center gap-2 text-sm font-normal">
              <Checkbox checked={hasHeader} onCheckedChange={(checked) => setHasHeader(checked === true)} />
              {t.firstRowHeader}
            </Label>
            <Label className="flex items-center gap-2 text-sm font-normal">
              <Checkbox checked={dedupe} onCheckedChange={(checked) => setDedupe(checked === true)} />
              {t.dedupe}
            </Label>
            <Label className="flex items-center gap-2 text-sm font-normal">
              <Checkbox checked={dropEmpty} onCheckedChange={(checked) => setDropEmpty(checked === true)} />
              {t.dropEmpty}
            </Label>
          </div>
        </PanelGroup>
        <PanelResult>
          <Button
            size="lg"
            className="w-full"
            disabled={headers.length === 0}
            onClick={() => saveBlob(exportTableXlsx(sheet?.name ?? "Datos", headers, result.rows), `${exportBase}.xlsx`)}
          >
            <DownloadIcon />
            Excel (.xlsx)
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={headers.length === 0}
              onClick={() => saveBlob(exportTableCsv(headers, result.rows), `${exportBase}.csv`)}
            >
              <DownloadIcon />
              CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={headers.length === 0}
              onClick={() => saveBlob(exportTableJson(headers, result.rows), `${exportBase}.json`)}
            >
              <DownloadIcon />
              JSON
            </Button>
          </div>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
