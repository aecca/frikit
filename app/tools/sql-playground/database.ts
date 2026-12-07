import type { Database, SqlJsStatic, SqlValue as EngineValue } from "sql.js";
import { type ImportTable, quoteIdent, type ResultRows, type SqlValue, sampleDatabaseSql, type TableSchema } from "./logic";

export function sampleDatabase(SQL: SqlJsStatic) {
  const db = new SQL.Database();
  db.exec(sampleDatabaseSql);
  return db;
}

export function openDatabase(SQL: SqlJsStatic, bytes: Uint8Array) {
  const db = new SQL.Database(bytes);
  try {
    db.exec("SELECT count(*) FROM sqlite_master");
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}

export function schemaOf(db: Database): TableSchema[] {
  const names = (db.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")[0]?.values ?? []).map(
    (row) => String(row[0]),
  );
  return names.map((name) => {
    const info = db.exec(`PRAGMA table_info(${quoteIdent(name)})`)[0]?.values ?? [];
    const count = db.exec(`SELECT count(*) FROM ${quoteIdent(name)}`)[0]?.values[0]?.[0];
    return {
      name,
      columns: info.map((row) => ({ name: String(row[1]), type: String(row[2] ?? ""), pk: Number(row[5]) > 0 })),
      rowCount: Number(count ?? 0),
    };
  });
}

function shown(value: EngineValue): SqlValue {
  return value instanceof Uint8Array ? `[BLOB ${value.byteLength}B]` : value;
}

export function execute(db: Database, sql: string): ResultRows {
  let result: ResultRows = { columns: [], rows: [] };
  for (const statement of db.iterateStatements(sql)) {
    try {
      const columns = statement.getColumnNames();
      const rows: SqlValue[][] = [];
      while (statement.step()) if (columns.length > 0) rows.push(statement.get().map(shown));
      if (columns.length > 0) result = { columns, rows };
    } finally {
      statement.free();
    }
  }
  return result;
}

export function importTables(db: Database, tables: ImportTable[]) {
  db.exec("SAVEPOINT importing");
  try {
    for (const table of tables) {
      const name = quoteIdent(table.name);
      db.exec(`DROP TABLE IF EXISTS ${name}`);
      db.exec(`CREATE TABLE ${name} (${table.columns.map((column) => `${quoteIdent(column.name)} ${column.type}`).join(", ")})`);
      const statement = db.prepare(`INSERT INTO ${name} VALUES (${table.columns.map(() => "?").join(", ")})`);
      try {
        for (const row of table.rows) statement.run(row);
      } finally {
        statement.free();
      }
    }
    db.exec("RELEASE importing");
  } catch (error) {
    db.exec("ROLLBACK TO importing");
    db.exec("RELEASE importing");
    throw error;
  }
}

export function versionOf(db: Database) {
  return (db.exec("SELECT total_changes(), schema_version FROM pragma_schema_version")[0]?.values[0] ?? []).join(":");
}

export function snapshotSince(db: Database, version: string) {
  if (versionOf(db) === version) return null;
  try {
    return db.export();
  } catch {
    return null;
  }
}
