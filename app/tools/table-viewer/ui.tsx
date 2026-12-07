import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { DropStage } from "~/components/file-drop";
import { DataTable } from "~/components/data-table";
import { DownloadIcon, SearchIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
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
import { tableXlsx } from "~/lib/xlsx";
import {
  exportTableCsv,
  exportTableJson,
  parseTableBytes,
  type SortState,
  splitHeader,
  type TableData,
  transformRows,
} from "./logic";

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
        <FileInput className="flex flex-1 flex-col" accept={accept} value={[]} onValueChange={openFile}>
          <DropStage title={t.dropTitle} hint={t.dropHint} choose={t.choose} pasteTarget="document" />
        </FileInput>
        {problem && (
          <p role="alert" className="self-center text-center text-sm text-destructive">
            {t.unreadable}
          </p>
        )}
      </WorkspaceEmpty>
    );
  }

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

        <DataTable
          headers={headers}
          rows={result.rows}
          label={source.name}
          empty={t.noRows}
          sort={sort}
          onSort={toggleSort}
          className="max-h-(--stage-h) min-h-0"
        />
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
          <MainButton
            size="lg"
            className="w-full"
            disabled={headers.length === 0}
            onClick={() => saveBlob(tableXlsx(sheet?.name ?? "Datos", headers, result.rows), `${exportBase}.xlsx`)}
          >
            <DownloadIcon />
            Excel (.xlsx)
          </MainButton>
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
