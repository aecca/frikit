import { strToU8 } from "fflate";
import initSqlJs, { type SqlJsStatic } from "sql.js";
import { beforeAll, describe, expect, it } from "vitest";
import { execute, importTables, openDatabase, sampleDatabase, schemaOf, snapshotSince, versionOf } from "./database";
import { readImport } from "./logic";

let SQL: SqlJsStatic;

beforeAll(async () => {
  SQL = await initSqlJs();
});

const gastos = strToU8(
  [
    "Fecha;Descripción;Monto",
    "15/03/2026;Señal de cable año 2026;1.234,56",
    "02/03/2026;Compra en Panadería Ñuñoa;999,00",
    "01/03/2026;Pago a José Peña;S/ 50,00",
    "01/03/2026;Pago a José Peña;S/ 50,00",
    "20/02/2026;Reembolso;-12,50",
    "05/01/2026;Café;8,90",
  ].join("\n"),
);

function imported() {
  const tables = readImport(gastos, "gastos.csv", "es-PE");
  if ("problem" in tables) throw new Error(tables.problem);
  const db = new SQL.Database();
  importTables(db, tables);
  return db;
}

describe("sql-playground database", () => {
  it("adds up imported amounts and handles dates with SQLite functions", () => {
    const db = imported();
    expect(execute(db, "SELECT round(sum(monto), 2) AS total, typeof(monto) AS tipo FROM gastos").rows).toEqual([[2329.96, "real"]]);
    expect(execute(db, "SELECT strftime('%m', fecha) AS mes, count(*) FROM gastos GROUP BY mes ORDER BY mes").rows).toEqual([
      ["01", 1],
      ["02", 1],
      ["03", 4],
    ]);
    expect(schemaOf(db)).toEqual([
      {
        name: "gastos",
        columns: [
          { name: "fecha", type: "TEXT", pk: false },
          { name: "descripcion", type: "TEXT", pk: false },
          { name: "monto", type: "REAL", pk: false },
        ],
        rowCount: 6,
      },
    ]);
    db.close();
  });

  it("returns the last result set, including empty ones", () => {
    const db = sampleDatabase(SQL);
    expect(execute(db, "SELECT 1 AS uno; SELECT nombre FROM clientes WHERE id = 99")).toEqual({ columns: ["nombre"], rows: [] });
    expect(execute(db, "CREATE TABLE notas (texto TEXT); INSERT INTO notas VALUES ('a')")).toEqual({ columns: [], rows: [] });
    expect(execute(db, "SELECT x'00ff' AS dato").rows).toEqual([["[BLOB 2B]"]]);
    expect(() => execute(db, "SELECT * FROM nada")).toThrow("no such table: nada");
    expect(execute(db, "SELECT count(*) FROM notas").rows).toEqual([[1]]);
    db.close();
  });

  it("takes a snapshot only when the data changed, and the snapshot restores it", () => {
    const db = imported();
    const start = versionOf(db);
    execute(db, "SELECT * FROM gastos");
    expect(snapshotSince(db, start)).toBeNull();
    execute(db, "DELETE FROM gastos WHERE monto < 0");
    const snapshot = snapshotSince(db, start);
    expect(snapshot).toBeInstanceOf(Uint8Array);
    const schema = versionOf(db);
    execute(db, "CREATE TABLE vacia (x)");
    expect(snapshotSince(db, schema)).toBeInstanceOf(Uint8Array);
    const restored = openDatabase(SQL, snapshot as Uint8Array);
    expect(execute(restored, "SELECT count(*) FROM gastos").rows).toEqual([[5]]);
    expect(schemaOf(restored).map((table) => table.name)).toEqual(["gastos"]);
    restored.close();
    db.close();
  });

  it("replaces a table on a second import and leaves nothing behind when one fails", () => {
    const db = imported();
    const tables = readImport(gastos, "gastos.csv", "es-PE");
    if ("problem" in tables) throw new Error(tables.problem);
    importTables(db, tables);
    expect(execute(db, "SELECT count(*) FROM gastos").rows).toEqual([[6]]);
    const broken = [{ name: "otra", columns: [{ name: "a", type: "TEXT" as const }], rows: [["x", "sobra"]] }];
    expect(() => importTables(db, broken)).toThrow();
    expect(schemaOf(db).map((table) => table.name)).toEqual(["gastos"]);
    db.close();
  });

  it("refuses files that are not SQLite databases", () => {
    expect(() => openDatabase(SQL, strToU8(`SQLite format 3\0${"x".repeat(200)}`))).toThrow("file is not a database");
  });
});
