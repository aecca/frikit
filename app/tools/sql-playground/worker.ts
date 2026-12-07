import { strToU8 } from "fflate";
import type { Database, SqlJsStatic } from "sql.js";
import { vendorUrl } from "~/lib/vendor";
import { execute, importTables, openDatabase, sampleDatabase, schemaOf, snapshotSince, versionOf } from "./database";
import {
  type ImportProblem,
  type QueryResult,
  type ResultRows,
  readImport,
  resultToCsv,
  resultToJson,
  resultToXlsx,
  type TableSchema,
} from "./logic";

export type ExportFormat = "csv" | "json" | "xlsx";

export type Command =
  | { id: number; type: "sample" }
  | { id: number; type: "open"; bytes: Uint8Array }
  | { id: number; type: "import"; bytes: Uint8Array; fileName: string; locale: string; fresh: boolean }
  | { id: number; type: "run"; sql: string; limit: number }
  | { id: number; type: "export"; format: ExportFormat }
  | { id: number; type: "save" };

export type Reply =
  | { id: number; type: "ready"; tables: TableSchema[]; snapshot: Uint8Array | null; first: string | null }
  | { id: number; type: "result"; result: QueryResult; tables: TableSchema[]; snapshot: Uint8Array | null }
  | { id: number; type: "file"; bytes: Uint8Array }
  | { id: number; type: "problem"; problem: ImportProblem }
  | { id: number; type: "failed"; message: string; tables: TableSchema[] | null; snapshot: Uint8Array | null }
  | { id: number; type: "unavailable" };

type Scope = {
  onmessage: ((event: MessageEvent<Command>) => void) | null;
  postMessage(message: Reply, transfer?: Transferable[]): void;
};

const scope = globalThis as unknown as Scope;
let engine: Promise<SqlJsStatic> | null = null;
let db: Database | null = null;
let last: ResultRows | null = null;

function load() {
  engine ??= import("sql.js").then((module) => {
    const exported = (module as { default?: unknown }).default ?? module;
    const init = (typeof exported === "function" ? exported : (exported as { default: unknown }).default) as (config: {
      locateFile: () => string;
    }) => Promise<SqlJsStatic>;
    return init({ locateFile: () => vendorUrl("sql.js@1.17.0/sql-wasm.wasm") });
  });
  engine.catch(() => {
    engine = null;
  });
  return engine;
}

function replace(next: Database) {
  if (db !== next) db?.close();
  db = next;
  last = null;
}

function exported(format: ExportFormat, result: ResultRows) {
  if (format === "xlsx") return resultToXlsx(result);
  return strToU8(format === "csv" ? resultToCsv(result) : resultToJson(result));
}

function handle(command: Command, SQL: SqlJsStatic): Reply {
  const { id } = command;
  if (command.type === "sample") {
    replace(sampleDatabase(SQL));
    return { id, type: "ready", tables: schemaOf(db as Database), snapshot: null, first: null };
  }
  if (command.type === "open") {
    replace(openDatabase(SQL, command.bytes));
    return { id, type: "ready", tables: schemaOf(db as Database), snapshot: null, first: null };
  }
  if (command.type === "import") {
    const tables = readImport(command.bytes, command.fileName, command.locale);
    if ("problem" in tables) return { id, type: "problem", problem: tables.problem };
    const target = command.fresh || !db ? new SQL.Database() : db;
    try {
      importTables(target, tables);
    } catch (error) {
      if (target !== db) target.close();
      throw error;
    }
    replace(target);
    return { id, type: "ready", tables: schemaOf(target), snapshot: target.export(), first: tables[0].name };
  }
  const current = db ?? sampleDatabase(SQL);
  db = current;
  if (command.type === "run") {
    const before = versionOf(current);
    const started = performance.now();
    try {
      const result = execute(current, command.sql);
      const durationMs = Math.max(0.1, Math.round((performance.now() - started) * 10) / 10);
      last = result.columns.length > 0 ? result : null;
      return {
        id,
        type: "result",
        result: { columns: result.columns, rows: result.rows.slice(0, command.limit), total: result.rows.length, durationMs },
        tables: schemaOf(current),
        snapshot: snapshotSince(current, before),
      };
    } catch (error) {
      last = null;
      return {
        id,
        type: "failed",
        message: error instanceof Error ? error.message : String(error),
        tables: schemaOf(current),
        snapshot: snapshotSince(current, before),
      };
    }
  }
  if (command.type === "export") {
    if (!last) throw new Error("No result to export");
    return { id, type: "file", bytes: exported(command.format, last) };
  }
  return { id, type: "file", bytes: current.export() };
}

function transferOf(reply: Reply): Transferable[] {
  if (reply.type === "file") return [reply.bytes.buffer];
  if ((reply.type === "ready" || reply.type === "result" || reply.type === "failed") && reply.snapshot) return [reply.snapshot.buffer];
  return [];
}

let queue = Promise.resolve();

scope.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    let SQL: SqlJsStatic;
    try {
      SQL = await load();
    } catch {
      scope.postMessage({ id: data.id, type: "unavailable" });
      return;
    }
    let reply: Reply;
    try {
      reply = handle(data, SQL);
    } catch (error) {
      reply = { id: data.id, type: "failed", message: error instanceof Error ? error.message : String(error), tables: null, snapshot: null };
    }
    scope.postMessage(reply, transferOf(reply));
  });
};
