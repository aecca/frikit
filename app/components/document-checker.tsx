import { useId, useMemo, useState, type ReactNode } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileList, FileRow } from "~/components/file-list";
import { DownloadIcon, FileSpreadsheetIcon, XIcon } from "~/components/icons";
import { OpenFile } from "~/components/open-file";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import {
  batchExportName,
  batchLimit,
  type BatchTable,
  buildExportData,
  exportBatchCsv,
  exportBatchXlsx,
  parseBatchTable,
  pickDocumentColumn,
} from "~/lib/document-batch";
import type { DocumentProblem, InvalidDocument } from "~/lib/documents";
import { saveBlob } from "~/lib/download";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";

export type CheckedDocument = { valid: true; formatted: string; detail?: string } | InvalidDocument;

export type Texts = {
  valid: string;
  invalid: string;
  summary: (valid: number, total: number, show: (value: number) => string) => string;
  copyValid: string;
  column: string;
  columnFallback: (index: number) => string;
  rows: (count: number, show: (value: number) => string) => string;
  remove: string;
  emptyFile: string;
  emptyCell: string;
  truncated: (shown: string, total: string) => string;
  exportName: string;
  sheetName: string;
  columns: { input: string; status: string; formatted: string; detail: string };
  problems: Record<DocumentProblem, string>;
};

const displayLimit = 200;
const csvAccept = ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain";

type CheckedRow = { line: number; input: string; result: CheckedDocument | null };

export function DocumentChecker({
  lang,
  label,
  placeholder,
  check,
  feminine = false,
  children,
}: {
  lang: Lang;
  label: string;
  placeholder: string;
  check: (value: string) => CheckedDocument;
  feminine?: boolean;
  children?: ReactNode;
}) {
  const { documentChecker, documentCheckerFeminine } = useMessages().components;
  const t = feminine ? { ...documentChecker, ...documentCheckerFeminine } : documentChecker;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [text, setText] = useState("");
  const [table, setTable] = useState<BatchTable | null>(null);
  const [column, setColumn] = useState(0);
  const [fileProblem, setFileProblem] = useState(false);

  const show = (value: number) => value.toLocaleString(locale);

  async function openFile(file: File) {
    setFileProblem(false);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = parseBatchTable(file.name, bytes, t.columnFallback);
      if (!parsed) {
        setFileProblem(true);
        return;
      }
      setTable(parsed);
      setColumn(pickDocumentColumn(parsed.rows, check));
    } catch {
      setFileProblem(true);
    }
  }

  function clearFile() {
    setTable(null);
    setColumn(0);
    setFileProblem(false);
  }

  const rows = useMemo<CheckedRow[]>(() => {
    if (table) {
      return table.rows.map((record, line) => {
        const input = (record[column] ?? "").trim();
        return { line, input, result: input ? check(input) : null };
      });
    }
    return text
      .split(/\r?\n/)
      .map((value, line) => ({ line, input: value.trim() }))
      .filter((row) => row.input)
      .slice(0, batchLimit)
      .map(({ line, input }) => ({ line, input, result: check(input) }));
  }, [table, column, text, check]);

  const validValues = useMemo(
    () => rows.flatMap((row) => (row.result?.valid ? [row.result.formatted] : [])),
    [rows],
  );

  function detailOf(row: CheckedRow) {
    if (!row.result) return t.emptyCell;
    return row.result.valid ? (row.result.detail ?? t.valid) : t.problems[row.result.problem];
  }

  function download(format: "csv" | "xlsx") {
    const exported = buildExportData(
      table,
      rows.map((row) => ({
        input: row.input,
        valid: row.result?.valid === true,
        formatted: row.result?.valid ? row.result.formatted : "",
        detail: detailOf(row),
      })),
      { ...t.columns, valid: t.valid, invalid: t.invalid },
    );
    const filename = batchExportName(table?.name ?? null, t.exportName, format);
    const blob =
      format === "csv"
        ? exportBatchCsv(exported.headers, exported.rows, table?.delimiter ?? ",")
        : exportBatchXlsx(t.sheetName, exported.headers, exported.rows);
    saveBlob(blob, filename);
  }

  const visible = rows.slice(0, displayLimit);
  const columns = table?.headers.map((header, index) => ({ value: String(index), label: header })) ?? [];

  return (
    <div className="grid gap-8">
      <div className="grid gap-3">
        {table ? (
          <div className="grid gap-4">
            <FileList>
              <FileRow icon={<FileSpreadsheetIcon />} name={table.name} meta={t.rows(table.rows.length, show)}>
                <OpenFile accept={csvAccept} onFile={(file) => void openFile(file)} onReject={() => setFileProblem(true)} />
                <Button variant="ghost" size="icon-sm" aria-label={t.remove} onClick={clearFile}>
                  <XIcon />
                </Button>
              </FileRow>
            </FileList>
            {table.headers.length > 1 && (
              <div className="flex flex-wrap items-center gap-3">
                <Label htmlFor={`${id}-column`}>{t.column}</Label>
                <Select
                  items={columns}
                  value={String(column)}
                  onValueChange={(value: string | null) => {
                    if (value !== null) setColumn(Number(value));
                  }}
                >
                  <SelectTrigger id={`${id}-column`} className="w-60 [contain:inline-size]">
                    <SelectValue className="min-w-0 truncate" />
                  </SelectTrigger>
                  <SelectContent>
                    {columns.map((item) => (
                      <SelectItem key={item.value} value={item.value} label={item.label}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center justify-end">
              <OpenFile accept={csvAccept} onFile={(file) => void openFile(file)} onReject={() => setFileProblem(true)} />
            </div>
            <div>
              <label htmlFor={id} className="sr-only">
                {label}
              </label>
              <Textarea
                id={id}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder={placeholder}
                spellCheck={false}
                autoComplete="off"
                className="min-h-36 tabular-nums"
              />
            </div>
          </>
        )}
        {fileProblem && (
          <p role="alert" className="text-sm text-destructive">
            {t.emptyFile}
          </p>
        )}
      </div>
      {rows.length > 0 && (
        <section aria-live="polite">
          <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
            <p className="font-medium">{t.summary(validValues.length, rows.length, show)}</p>
            <div className="flex flex-wrap items-center gap-2">
              {rows.length > 1 && validValues.length > 0 && (
                <CopyButton size="sm" value={validValues.join("\n")} label={t.copyValid} />
              )}
              <Button variant="outline" size="sm" onClick={() => download("csv")}>
                <DownloadIcon />
                CSV
              </Button>
              <Button variant="outline" size="sm" onClick={() => download("xlsx")}>
                <DownloadIcon />
                Excel
              </Button>
            </div>
          </div>
          <ul className="mt-3 grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[1.25rem_minmax(11rem,max-content)_minmax(0,1fr)] sm:gap-x-8">
            {visible.map((row) => {
              const ok = row.result?.valid === true;
              return (
                <li key={row.line} className="col-span-full grid grid-cols-subgrid py-2">
                  <span className="pt-0.5">
                    <StatusMark ok={ok} label={ok ? t.valid : t.invalid} />
                  </span>
                  <span className="font-medium break-all tabular-nums">
                    {row.result?.valid ? row.result.formatted : row.input || "—"}
                  </span>
                  <span className="col-start-2 text-muted-foreground sm:col-start-auto">{detailOf(row)}</span>
                </li>
              );
            })}
          </ul>
          {rows.length > displayLimit && (
            <p className="mt-3 text-sm text-muted-foreground">{t.truncated(show(displayLimit), show(rows.length))}</p>
          )}
        </section>
      )}
      {children}
    </div>
  );
}
