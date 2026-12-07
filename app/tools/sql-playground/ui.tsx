import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Database, SqlJsStatic } from "sql.js";
import { DatabaseIcon, DownloadIcon, FileSpreadsheetIcon, FileUpIcon, LoaderCircleIcon, PlayIcon, RotateCcwIcon, TableIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { takeAllFiles } from "~/lib/handoff";
import type { Lang } from "~/lib/paths";
import { vendorUrl } from "~/lib/vendor";
import {
  inferColumnTypes,
  isSqliteHeader,
  parseImportTable,
  type QueryResultSet,
  quoteIdent,
  resultToCsv,
  resultToJson,
  resultToXlsx,
  sampleDatabaseSql,
  sampleQuerySql,
  type TableSchema,
} from "./logic";

let sqlPromise: Promise<SqlJsStatic> | null = null;

async function loadSqlJs(): Promise<SqlJsStatic> {
  sqlPromise ??= (async () => {
    const mod = (await import("sql.js")) as unknown as { default?: unknown };
    const candidate = mod.default ?? mod;
    const init = (typeof candidate === "function" ? candidate : (candidate as { default?: unknown })?.default) as (
      config?: { locateFile?: (file: string) => string },
    ) => Promise<SqlJsStatic>;
    const wasmPath = vendorUrl("sql.js@1.17.0/sql-wasm.wasm");
    return init({ locateFile: () => wasmPath });
  })();
  sqlPromise.catch(() => {
    sqlPromise = null;
  });
  return sqlPromise;
}

function inspectSchema(db: Database): TableSchema[] {
  const res = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;");
  const names = (res[0]?.values ?? []).map((row) => String(row[0]));
  return names.map((name) => {
    const info = db.exec(`PRAGMA table_info(${quoteIdent(name)});`);
    const columns = (info[0]?.values ?? []).map((row) => ({
      name: String(row[1]),
      type: String(row[2] || "TEXT"),
      pk: Number(row[5]) > 0,
    }));
    const countRes = db.exec(`SELECT COUNT(*) FROM ${quoteIdent(name)};`);
    const rowCount = Number(countRes[0]?.values?.[0]?.[0] ?? 0);
    return { name, columns, rowCount };
  });
}

export default function SqlPlayground({ lang: _lang }: { lang: Lang }) {
  const texts = useMessages().tools["sql-playground"];
  const t = texts.ui;
  const fileInput = useRef<HTMLInputElement>(null);
  const dbRef = useRef<Database | null>(null);
  const sqlRef = useRef<SqlJsStatic | null>(null);

  const [loading, setLoading] = useState(true);
  const [dbName, setDbName] = useState("ejemplo-ventas.sqlite");
  const [tables, setTables] = useState<TableSchema[]>([]);
  const [query, setQuery] = useState(sampleQuerySql);
  const [result, setResult] = useState<QueryResultSet | null>(null);
  const [error, setError] = useState<string | null>(null);

  function executeQuery(sqlText: string) {
    const db = dbRef.current;
    if (!db || !sqlText.trim()) return;
    setError(null);
    const start = performance.now();
    try {
      const sets = db.exec(sqlText);
      const durationMs = Math.max(0.1, Number((performance.now() - start).toFixed(1)));
      setTables(inspectSchema(db));
      if (sets.length === 0) {
        setResult({ columns: [], rows: [], durationMs });
        return;
      }
      const last = sets[sets.length - 1];
      setResult({
        columns: last.columns,
        rows: last.values.map((row) =>
          row.map((val) => (val instanceof Uint8Array ? `[BLOB ${val.byteLength}B]` : (val as string | number | null))),
        ),
        durationMs,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t.queryError);
    }
  }

  const openFile = useEffectEvent(async (file: File) => {
    const SQL = sqlRef.current ?? (await loadSqlJs());
    sqlRef.current = SQL;
    setError(null);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (isSqliteHeader(bytes)) {
      dbRef.current?.close();
      const db = new SQL.Database(bytes);
      dbRef.current = db;
      setDbName(file.name);
      const schema = inspectSchema(db);
      setTables(schema);
      const first = schema[0]?.name;
      const nextSql = first ? `SELECT * FROM ${quoteIdent(first)} LIMIT 100;` : "SELECT name FROM sqlite_master WHERE type='table';";
      setQuery(nextSql);
      executeQuery(nextSql);
      return;
    }

    const parsed = parseImportTable(bytes, file.name);
    if (parsed.length === 0) {
      setError(t.importError);
      return;
    }
    const db = dbRef.current ?? new SQL.Database();
    dbRef.current = db;
    for (const tbl of parsed) {
      const types = inferColumnTypes(tbl.columns, tbl.rows);
      db.run(`DROP TABLE IF EXISTS ${quoteIdent(tbl.tableName)};`);
      const defs = tbl.columns.map((c, idx) => `${quoteIdent(c)} ${types[idx]}`).join(", ");
      db.run(`CREATE TABLE ${quoteIdent(tbl.tableName)} (${defs});`);
      const placeholders = tbl.columns.map(() => "?").join(", ");
      const stmt = db.prepare(`INSERT INTO ${quoteIdent(tbl.tableName)} VALUES (${placeholders});`);
      db.run("BEGIN TRANSACTION;");
      try {
        for (const row of tbl.rows) {
          stmt.run(
            row.map((val, idx) => {
              const trimmed = val.trim();
              if (!trimmed) return null;
              if (types[idx] === "REAL") {
                const n = Number(trimmed);
                return Number.isFinite(n) ? n : trimmed;
              }
              return trimmed;
            }),
          );
        }
        db.run("COMMIT;");
      } catch (e) {
        db.run("ROLLBACK;");
        throw e;
      } finally {
        stmt.free();
      }
    }
    setDbName(file.name);
    const schema = inspectSchema(db);
    setTables(schema);
    const target = parsed[0].tableName;
    const nextSql = `SELECT * FROM ${quoteIdent(target)} LIMIT 100;`;
    setQuery(nextSql);
    executeQuery(nextSql);
  });

  function resetSample() {
    const SQL = sqlRef.current;
    if (!SQL) return;
    dbRef.current?.close();
    const db = new SQL.Database();
    db.run(sampleDatabaseSql);
    dbRef.current = db;
    setDbName("ejemplo-ventas.sqlite");
    setTables(inspectSchema(db));
    setQuery(sampleQuerySql);
    executeQuery(sampleQuerySql);
  }

  useEffect(() => {
    let active = true;
    void loadSqlJs().then(async (SQL) => {
      if (!active) return;
      sqlRef.current = SQL;
      const [handed] = takeAllFiles();
      if (handed) {
        await openFile(handed);
      } else {
        const db = new SQL.Database();
        db.run(sampleDatabaseSql);
        dbRef.current = db;
        setTables(inspectSchema(db));
        executeQuery(sampleQuerySql);
      }
      if (active) setLoading(false);
    }, () => {
      if (active) {
        setError(t.loadError);
        setLoading(false);
      }
    });
    return () => {
      active = false;
      dbRef.current?.close();
      dbRef.current = null;
    };
  }, []);

  function downloadSqlite() {
    const db = dbRef.current;
    if (!db) return;
    const bytes = db.export();
    saveBlob(new Blob([bytes.slice()], { type: "application/x-sqlite3" }), dbName.endsWith(".sqlite") ? dbName : `${dbName}.sqlite`);
  }

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-3">
        <CanvasBar title={dbName} meta={t.tablesCount(tables.length)}>
          <input
            ref={fileInput}
            type="file"
            accept=".sqlite,.db,.sqlite3,.csv,.tsv,.xlsx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void openFile(f);
            }}
          />
          <Button variant="ghost" size="sm" onClick={resetSample} disabled={loading}>
            <RotateCcwIcon />
            {t.resetSample}
          </Button>
          <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()} disabled={loading}>
            <FileUpIcon />
            {t.openFile}
          </Button>
        </CanvasBar>

        {loading ? (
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
                <MainButton size="sm" onClick={() => executeQuery(query)}>
                  <PlayIcon />
                  {t.run}
                </MainButton>
              </div>
              <Textarea
                aria-label={t.queryLabel}
                rows={7}
                spellCheck={false}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    executeQuery(query);
                  }
                }}
                className="font-mono text-[13px] leading-relaxed"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 font-mono text-xs text-destructive">
                {error}
              </p>
            )}

            {result && !error && (
              <div className="grid gap-2">
                <p className="text-xs text-muted-foreground tabular-nums">
                  {result.columns.length > 0 ? t.resultStats(result.rows.length, result.durationMs) : t.executedOk(result.durationMs)}
                </p>
                {result.columns.length > 0 && (
                  <div tabIndex={0} role="region" aria-label={dbName} className="max-h-[min(46dvh,28rem)] overflow-auto rounded-xl border bg-card">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 bg-card text-muted-foreground shadow-[inset_0_-1px_0_var(--border)]">
                        <tr>
                          {result.columns.map((col, idx) => (
                            <th key={`c-${idx}`} className="border-r px-3 py-2 text-left font-medium last:border-r-0">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {result.rows.slice(0, 200).map((row, rIdx) => (
                          <tr key={`r-${rIdx}`} className="hover:bg-muted/35">
                            {row.map((val, cIdx) => (
                              <td key={`v-${cIdx}`} className="border-r px-3 py-1.5 font-mono last:border-r-0">
                                {val === null ? <span className="text-muted-foreground italic">NULL</span> : String(val)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.schemaLabel}>
          <div className="grid max-h-80 gap-2 overflow-y-auto pr-1">
            {tables.map((tbl) => (
              <div key={tbl.name} className="grid gap-1 rounded-lg border bg-background p-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = `SELECT * FROM ${quoteIdent(tbl.name)} LIMIT 100;`;
                    setQuery(next);
                    executeQuery(next);
                  }}
                  className="flex items-center justify-between gap-2 text-left text-xs font-semibold hover:text-brand"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <TableIcon className="size-3.5 shrink-0 text-muted-foreground" />
                    {tbl.name}
                  </span>
                  <span className="shrink-0 font-normal text-muted-foreground tabular-nums">{tbl.rowCount}</span>
                </button>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {tbl.columns.map((col) => (
                    <span key={col.name} className="inline-flex items-center gap-1 rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                      {col.pk && <span className="text-[9.5px] font-semibold text-foreground">PK</span>}
                      {col.name}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-pretty text-muted-foreground">{t.importHint}</p>
        </PanelGroup>

        <PanelResult>
          <Button
            size="lg"
            className="w-full"
            disabled={!result || result.columns.length === 0}
            onClick={() => {
              if (!result) return;
              const bytes = resultToXlsx(result);
              saveBlob(new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "consulta.xlsx");
            }}
          >
            <FileSpreadsheetIcon />
            {t.exportXlsx}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!result || result.columns.length === 0}
              onClick={() => result && saveBlob(new Blob([`\uFEFF${resultToCsv(result)}`], { type: "text/csv;charset=utf-8" }), "consulta.csv")}
            >
              <DownloadIcon />
              CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!result || result.columns.length === 0}
              onClick={() => result && saveBlob(new Blob([resultToJson(result)], { type: "application/json" }), "consulta.json")}
            >
              <DownloadIcon />
              JSON
            </Button>
          </div>
          <Button variant="ghost" size="sm" className="w-full" disabled={loading} onClick={downloadSqlite}>
            <DatabaseIcon />
            {t.exportSqlite}
          </Button>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
