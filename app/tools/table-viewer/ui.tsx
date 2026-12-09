import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { useEffect, useEffectEvent, useId, useMemo, useState } from "react";
import { DataTable } from "~/components/data-table";
import { DropStage } from "~/components/file-drop";
import { DownloadIcon, SearchIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Working } from "~/components/working";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { type Delimiter, delimiters } from "~/lib/csv";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { keyed } from "~/lib/keys";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { afterPaint } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import {
  csvDelimiter,
  exportTableCsv,
  exportTableJson,
  exportTableXlsx,
  filterRows,
  parseTableBytes,
  type SortState,
  sortRows,
  splitHeader,
  type TableData,
  type TableProblem,
  typeColumns,
} from "./logic";

const accept =
  ".xlsx,.xls,.csv,.tsv,.txt,text/csv,text/tab-separated-values,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export default function TableViewer({ lang }: { lang: Lang }) {
  const t = useMessages().tools["table-viewer"].ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [source, setSource] = useState<{ name: string; size: number; data: TableData } | null>(null);
  const [problem, setProblem] = useState<TableProblem | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [hasHeader, setHasHeader] = useState(true);
  const [query, setQuery] = useState("");
  const [dedupe, setDedupe] = useState(false);
  const [dropEmpty, setDropEmpty] = useState(true);
  const [sort, setSort] = useState<SortState>(null);
  const [delimiter, setDelimiter] = useState<Delimiter | null>(null);

  async function openFile(files: File[]) {
    const file = files[0];
    if (!file) return;
    setProblem(null);
    setOpening(file.name);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      await afterPaint();
      const data = parseTableBytes(bytes, file.name, { locale, booleans: t.booleans });
      if ("problem" in data) {
        setProblem(data.problem);
        return;
      }
      setSource({ name: file.name, size: file.size, data });
      setSheetIndex(0);
      setQuery("");
      setDedupe(false);
      setSort(null);
    } catch {
      setProblem("unreadable");
    } finally {
      setOpening(null);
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

  const typing = useMemo(
    () => (source ? typeColumns(source.data, body, headers.length, locale) : null),
    [source, body, headers.length, locale],
  );

  const filtered = useMemo(() => filterRows({ body, query, dedupe, dropEmpty }), [body, query, dedupe, dropEmpty]);

  const rows = useMemo(() => (sort && typing ? sortRows(filtered.rows, sort, typing) : filtered.rows), [filtered, sort, typing]);

  function toggleSort(column: number) {
    setSort((current) => {
      if (!current || current.column !== column) return { column, direction: "asc" };
      if (current.direction === "asc") return { column, direction: "desc" };
      return null;
    });
  }

  const showCount = (n: number) => formatNumber(n, locale);
  const separator = delimiter ?? csvDelimiter(locale);
  const message = problem ? t.problems[problem] : null;
  const openingNotice = opening && <Working className="flex-1 fill-mode-both [animation-delay:300ms]" title={t.opening} detail={opening} />;

  if (!source || !typing) {
    return (
      <WorkspaceEmpty className="gap-3">
        {openingNotice || (
          <FileInput className="flex flex-1 flex-col" accept={accept} value={[]} onValueChange={openFile} onReject={() => setProblem("unsupported")}>
            <DropStage title={t.dropTitle} hint={t.dropHint} choose={t.choose} pasteTarget="document" onSample={openFile} />
          </FileInput>
        )}
        {message && (
          <p role="alert" className="self-center text-center text-sm text-pretty text-destructive">
            {message}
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
          meta={`${t.summary(rows.length, headers.length, showCount)} · ${formatBytes(source.size, locale)}${
            filtered.removedDupes > 0 ? ` · ${t.dupesRemoved(filtered.removedDupes, showCount)}` : ""
          }`}
        >
          <FileInput accept={accept} value={[]} onValueChange={openFile} onReject={() => setProblem("unsupported")}>
            <FileInputTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>{t.otherFile}</FileInputTrigger>
          </FileInput>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t.clear}
            onClick={() => {
              setSource(null);
              setProblem(null);
            }}
          >
            <XIcon />
          </Button>
        </CanvasBar>

        {message && (
          <p role="alert" className="text-sm text-pretty text-destructive">
            {message}
          </p>
        )}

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

        {openingNotice || (
          <DataTable
            headers={headers}
            rows={rows}
            numeric={typing.numeric}
            label={source.name}
            empty={t.noRows}
            sort={sort}
            onSort={toggleSort}
            className="max-h-(--stage-h) min-h-0"
          />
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
        <PanelGroup label={t.csvDelimiter} labelId={`${id}-delimiter`}>
          <Select
            items={delimiters.map((value) => ({ value, label: t.delimiters[value] }))}
            value={separator}
            onValueChange={(next: Delimiter | null) => {
              if (next) setDelimiter(next);
            }}
          >
            <SelectTrigger aria-labelledby={`${id}-delimiter`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {delimiters.map((value) => (
                <SelectItem key={value} value={value} label={t.delimiters[value]}>
                  {t.delimiters[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PanelGroup>
        <PanelResult>
          <MainButton
            size="lg"
            className="w-full"
            disabled={headers.length === 0}
            onClick={() => saveBlob(exportTableXlsx(sheet?.name ?? exportBase, headers, rows, typing.valueAt), `${exportBase}.xlsx`)}
          >
            <DownloadIcon />
            Excel (.xlsx)
          </MainButton>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={headers.length === 0}
              onClick={() => saveBlob(exportTableCsv(headers, rows, separator), `${exportBase}.csv`)}
            >
              <DownloadIcon />
              CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={headers.length === 0}
              onClick={() => saveBlob(exportTableJson(headers, rows, typing.valueAt), `${exportBase}.json`)}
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
