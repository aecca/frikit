import { useEffect, useEffectEvent, useRef, useState } from "react";
import { DatabaseIcon, DownloadIcon, FileSpreadsheetIcon, FileUpIcon, LoaderCircleIcon, PlayIcon, RotateCcwIcon, TableIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { useServiceWorkerSettled } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { baseName } from "~/lib/files";
import { hasFiles, takeAllFiles } from "~/lib/handoff";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { useVisibleRows } from "~/lib/visible-rows";
import { createEngine, type Engine, Stopped, Unavailable } from "./engine";
import { explainSqlError, isSqliteHeader, type QueryResult, quoteIdent, sampleQuerySql, type TableSchema } from "./logic";
import type { ExportFormat } from "./worker";

type BusyKind = "start" | "run" | "open" | "restore" | "file";

type Busy = { kind: BusyKind; since: number };

type Failure = { text: string; detail?: string };

type Live = () => boolean;

const sampleName = "ejemplo-ventas.sqlite";
const rowHeight = 29;

const fileTypes: Record<ExportFormat | "sqlite", string> = {
  csv: "text/csv;charset=utf-8",
  json: "application/json;charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  sqlite: "application/vnd.sqlite3",
};

function useElapsed(since: number | null) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (since === null) return;
    const timer = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(timer);
  }, [since]);
  return since === null ? 0 : Math.max(0, now - since);
}

function ResultTable({ result, label }: { result: QueryResult; label: string }) {
  const { ref, start, end, before, after } = useVisibleRows<HTMLDivElement>(result.rows.length, rowHeight);
  return (
    <div ref={ref} tabIndex={0} role="region" aria-label={label} className="max-h-[max(16rem,calc(var(--stage-h)-16rem))] overflow-auto rounded-xl border bg-card">
      <table className="w-full border-separate border-spacing-0 text-xs">
        <thead className="sticky top-0 z-10 bg-card text-muted-foreground">
          <tr>
            {result.columns.map((column, index) => (
              <th key={`${index}-${column}`} scope="col" className="h-8 border-r border-b px-3 text-left font-medium whitespace-nowrap last:border-r-0">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {before > 0 && <tr aria-hidden style={{ height: before }} />}
          {result.rows.slice(start, end).map((row, offset) => (
            <tr key={start + offset} className="hover:bg-muted/35">
              {row.map((value, column) => {
                const text = value === null ? "" : String(value);
                return (
                  <td
                    key={`${column}-${result.columns[column]}`}
                    title={text.length > 40 ? text : undefined}
                    className="h-[29px] max-w-80 truncate border-r border-b px-3 font-mono whitespace-nowrap last:border-r-0"
                  >
                    {value === null ? <span className="text-muted-foreground italic">NULL</span> : text}
                  </td>
                );
              })}
            </tr>
          ))}
          {after > 0 && <tr aria-hidden style={{ height: after }} />}
        </tbody>
      </table>
    </div>
  );
}

export default function SqlPlayground({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["sql-playground"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const fileInput = useRef<HTMLInputElement>(null);
  const engine = useRef<Engine | null>(null);
  const job = useRef(0);
  const settled = useServiceWorkerSettled();
  const [brought] = useState(hasFiles);
  const starts = settled || brought;
  const [busy, setBusy] = useState<Busy | null>({ kind: "start", since: 0 });
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [dbName, setDbName] = useState(sampleName);
  const [tables, setTables] = useState<TableSchema[]>([]);
  const [query, setQuery] = useState(sampleQuerySql);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [runs, setRuns] = useState(0);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const elapsed = useElapsed(busy ? busy.since : null);
  const show = (value: number) => formatNumber(value, locale, 1);

  function describe(message: string): Failure {
    const explained = explainSqlError(message);
    if (!explained) return { text: t.unknownError, detail: message };
    const explain: (parts: string[]) => string = t.errors[explained.kind];
    return { text: explain(explained.parts), detail: message };
  }

  async function perform(kind: BusyKind, task: (current: Engine, live: Live) => Promise<void>) {
    const current = engine.current;
    if (!current) return;
    const token = ++job.current;
    const live = () => token === job.current;
    setBusy({ kind, since: performance.now() });
    try {
      await task(current, live);
    } catch (error) {
      if (!live() || error instanceof Stopped) return;
      if (error instanceof Unavailable) setUnavailable(true);
      else setFailure(describe(error instanceof Error ? error.message : String(error)));
    } finally {
      if (live()) setBusy(null);
    }
  }

  async function runQuery(current: Engine, sql: string, live: Live) {
    const reply = await current.run(sql);
    if (!live()) return;
    if (reply.type === "result") {
      setTables(reply.tables);
      setResult(reply.result);
      setRuns((current) => current + 1);
      setFailure(null);
    } else if (reply.type === "failed") {
      if (reply.tables) setTables(reply.tables);
      setResult(null);
      setFailure(describe(reply.message));
    }
  }

  function execute(sql: string) {
    if (!sql.trim() || busy) return;
    setNotice(null);
    void perform("run", (current, live) => runQuery(current, sql, live));
  }

  async function openInto(current: Engine, file: File, live: Live) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!live()) return;
    setFailure(null);
    setNotice(null);
    if (isSqliteHeader(bytes)) {
      const reply = await current.open(bytes);
      if (!live()) return;
      if (reply.type === "failed") {
        setFailure(describe(reply.message));
        return;
      }
      if (reply.type !== "ready") return;
      setDbName(file.name);
      setTables(reply.tables);
      const first = reply.tables[0]?.name;
      const sql = first ? `SELECT * FROM ${quoteIdent(first)} LIMIT 100;` : "SELECT name FROM sqlite_master WHERE type = 'table';";
      setQuery(sql);
      await runQuery(current, sql, live);
      return;
    }
    const fresh = current.isSample();
    const reply = await current.importFile(bytes, file.name, locale);
    if (!live()) return;
    if (reply.type === "problem") {
      setFailure({ text: t.importProblems[reply.problem] });
      return;
    }
    if (reply.type === "failed") {
      setFailure(describe(reply.message));
      return;
    }
    if (reply.type !== "ready" || !reply.first) return;
    if (fresh) setDbName(`${baseName(file.name)}.sqlite`);
    setTables(reply.tables);
    const sql = `SELECT * FROM ${quoteIdent(reply.first)} LIMIT 100;`;
    setQuery(sql);
    await runQuery(current, sql, live);
  }

  function openFile(file: File) {
    void perform("open", (current, live) => openInto(current, file, live));
  }

  function resetSample() {
    setNotice(null);
    void perform("open", async (current, live) => {
      const reply = await current.startSample();
      if (!live() || reply.type !== "ready") return;
      setDbName(sampleName);
      setTables(reply.tables);
      setQuery(sampleQuerySql);
      setFailure(null);
      await runQuery(current, sampleQuerySql, live);
    });
  }

  async function cancel() {
    const current = engine.current;
    if (!current) return;
    const token = ++job.current;
    setBusy({ kind: "restore", since: performance.now() });
    try {
      const reply = await current.cancel();
      if (token !== job.current) return;
      if (reply.type === "ready") setTables(reply.tables);
      setResult(null);
      setFailure(null);
      setNotice(t.cancelled);
    } catch (error) {
      if (token === job.current && error instanceof Unavailable) setUnavailable(true);
    } finally {
      if (token === job.current) setBusy(null);
    }
  }

  function download(format: ExportFormat | "sqlite") {
    void perform("file", async (current, live) => {
      const bytes = await current.file(format);
      if (!live()) return;
      const name = format !== "sqlite" ? `consulta.${format}` : /\.(?:sqlite3?|db)$/i.test(dbName) ? dbName : `${baseName(dbName)}.sqlite`;
      saveBlob(new Blob([bytes.slice()], { type: fileTypes[format] }), name);
    });
  }

  const begin = useEffectEvent(() => {
    void perform("start", async (current, live) => {
      const reply = await current.startSample();
      if (!live()) return;
      if (reply.type !== "ready") {
        setUnavailable(true);
        return;
      }
      setTables(reply.tables);
      setReady(true);
      const [handed] = takeAllFiles();
      if (handed) await openInto(current, handed, live);
      else await runQuery(current, sampleQuerySql, live);
    });
  });

  useEffect(() => {
    if (!starts) return;
    const current = createEngine();
    engine.current = current;
    begin();
    return () => {
      current.close();
      engine.current = null;
    };
  }, [starts]);

  const working = busy !== null;
  const slow = busy !== null && busy.kind !== "start" && elapsed >= 300;
  const hasRows = !!result && result.columns.length > 0 && !working;
  const stats = result
    ? result.columns.length === 0
      ? t.executedOk(show(result.durationMs))
      : result.total > result.rows.length
        ? t.resultPartial(show(result.rows.length), show(result.total), show(result.durationMs))
        : t.resultStats(result.total, show(result.total), show(result.durationMs))
    : null;

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-3">
        <CanvasBar title={dbName} meta={t.tablesCount(tables.length)}>
          <input
            ref={fileInput}
            type="file"
            accept=".sqlite,.sqlite3,.db,.csv,.tsv,.txt,.xlsx,.xls"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) openFile(file);
            }}
          />
          <Button variant="ghost" size="sm" onClick={resetSample} disabled={!ready || working}>
            <RotateCcwIcon />
            {t.resetSample}
          </Button>
          <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()} disabled={!ready || working}>
            <FileUpIcon />
            {t.openFile}
          </Button>
        </CanvasBar>

        {unavailable ? (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {t.loadError}
          </p>
        ) : !ready ? (
          <div className="grid min-h-60 flex-1 place-items-center text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <LoaderCircleIcon className="size-4 animate-spin" />
              {t.loading}
            </span>
          </div>
        ) : (
          <>
            <div className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">{t.queryLabel}</span>
                <MainButton size="sm" onClick={() => execute(query)} disabled={working}>
                  {slow && busy.kind === "run" ? <LoaderCircleIcon className="animate-spin" /> : <PlayIcon />}
                  {t.run}
                </MainButton>
              </div>
              <Textarea
                aria-label={t.queryLabel}
                rows={7}
                spellCheck={false}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                    event.preventDefault();
                    execute(query);
                  }
                }}
                className="font-mono text-[13px] leading-relaxed"
              />
            </div>

            {slow && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
                <span className="inline-flex items-center gap-2">
                  <LoaderCircleIcon aria-hidden className="size-4 animate-spin" />
                  {t.busy[busy.kind]}
                  <span className="text-muted-foreground tabular-nums">{t.elapsed(show(elapsed / 1000))}</span>
                </span>
                {busy.kind !== "restore" && (
                  <Button variant="outline" size="sm" onClick={() => void cancel()}>
                    {t.cancel}
                  </Button>
                )}
              </div>
            )}

            {notice && !working && <p className="text-sm text-muted-foreground">{notice}</p>}

            {failure && !working && (
              <div role="alert" className="grid gap-1 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                <p className="text-pretty">{failure.text}</p>
                {failure.detail && (
                  <p className="font-mono text-xs break-words text-destructive/80">
                    {t.sqliteSays} {failure.detail}
                  </p>
                )}
              </div>
            )}

            {result && !failure && (
              <div key={runs} className="grid animate-in gap-2 duration-300 fade-in motion-reduce:animate-none">
                <p className="text-xs text-muted-foreground tabular-nums">{stats}</p>
                {result.columns.length > 0 && <ResultTable result={result} label={dbName} />}
              </div>
            )}
          </>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.schemaLabel}>
          <div className="grid max-h-80 gap-2 overflow-y-auto pr-1">
            {tables.map((table) => (
              <div key={table.name} className="grid gap-1 rounded-lg border bg-background p-2.5">
                <button
                  type="button"
                  disabled={working}
                  onClick={() => {
                    const next = `SELECT * FROM ${quoteIdent(table.name)} LIMIT 100;`;
                    setQuery(next);
                    execute(next);
                  }}
                  className="flex items-center justify-between gap-2 text-left text-xs font-semibold hover:text-brand disabled:pointer-events-none"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <TableIcon className="size-3.5 shrink-0 text-muted-foreground" />
                    {table.name}
                  </span>
                  <span className="shrink-0 font-normal text-muted-foreground tabular-nums">{formatNumber(table.rowCount, locale)}</span>
                </button>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {table.columns.map((column) => (
                    <span
                      key={column.name}
                      className="inline-flex items-center gap-1 rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground"
                    >
                      {column.pk && <span className="text-[9.5px] font-semibold text-foreground">PK</span>}
                      {column.name}
                      {column.type && <span className="opacity-60">{column.type}</span>}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-pretty text-muted-foreground">{t.importHint}</p>
        </PanelGroup>

        <PanelResult>
          <Button size="lg" className="w-full" disabled={!hasRows} onClick={() => download("xlsx")}>
            <FileSpreadsheetIcon />
            {t.exportXlsx}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" disabled={!hasRows} onClick={() => download("csv")}>
              <DownloadIcon />
              CSV
            </Button>
            <Button variant="outline" size="sm" disabled={!hasRows} onClick={() => download("json")}>
              <DownloadIcon />
              JSON
            </Button>
          </div>
          <Button variant="ghost" size="sm" className="w-full" disabled={!ready || working} onClick={() => download("sqlite")}>
            <DatabaseIcon />
            {t.exportSqlite}
          </Button>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
