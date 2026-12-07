import { describe, expect, it } from "vitest";
import {
  csvToJson,
  decodeBytes,
  detectDelimiter,
  jsonToCsv,
  looksLikeHeader,
  looksLikeJson,
  outputDelimiter,
  outputName,
  parseCsv,
  readCsv,
  readSource,
  valueToCsv,
} from "./logic";

function json(text: string) {
  const result = csvToJson(text);
  if (result.to !== "json") throw new Error("expected json");
  return { ...result, data: JSON.parse(result.text) as unknown };
}

function csv(text: string, delimiter: "," | ";" | "\t" | "|" = ",") {
  const result = jsonToCsv(text, delimiter);
  if (!("text" in result)) throw new Error(`expected csv, got ${result.problem}`);
  return result;
}

describe("parseCsv", () => {
  it("reads quotes, doubled quotes, delimiters and line breaks inside cells", () => {
    expect(parseCsv('a,"b, c","say ""hi""","two\nlines"\r\n1,2,3,4', ",")).toEqual([
      ["a", "b, c", 'say "hi"', "two\nlines"],
      ["1", "2", "3", "4"],
    ]);
  });

  it("handles CRLF, CR, a missing final line break and blank lines", () => {
    expect(parseCsv("a;b\r\n1;2\r\n\r\n3;4\r5;6", ";")).toEqual([
      ["a", "b"],
      ["1", "2"],
      ["3", "4"],
      ["5", "6"],
    ]);
  });

  it("keeps empty cells and skips a BOM", () => {
    expect(parseCsv("﻿a,,c\n,,x\n", ",")).toEqual([
      ["a", "", "c"],
      ["", "", "x"],
    ]);
  });

  it("takes the rest of the text when a quote is never closed", () => {
    expect(parseCsv('a,"b\nc', ",")).toEqual([["a", "b\nc"]]);
  });

  it("stops at the row limit", () => {
    expect(parseCsv("1\n2\n3\n4", ",", 2)).toEqual([["1"], ["2"]]);
  });
});

describe("detectDelimiter", () => {
  it("finds commas, semicolons, tabs and pipes", () => {
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",");
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(detectDelimiter("a\tb\tc\n1\t2\t3")).toBe("\t");
    expect(detectDelimiter("a|b|c\n1|2|3")).toBe("|");
  });

  it("prefers semicolons when commas are decimals", () => {
    expect(detectDelimiter("producto;precio;stock\nPan;1,50;20\nLeche;3,20;7\nQueso;12;3")).toBe(";");
  });

  it("ignores delimiters inside quotes", () => {
    expect(detectDelimiter('nombre;nota\n"Pérez, Ana";18\n"Rojas, Luis";15')).toBe(";");
  });

  it("follows an Excel sep= line", () => {
    expect(detectDelimiter("sep=|\na,b|c\n1,2|3")).toBe("|");
  });

  it("falls back to commas for a single column", () => {
    expect(detectDelimiter("nombre\nAna\nLuis")).toBe(",");
  });
});

describe("looksLikeHeader", () => {
  it("accepts unique names over data", () => {
    expect(looksLikeHeader([["nombre", "edad"], ["Ana", "31"]])).toBe(true);
    expect(looksLikeHeader([["id", "", "total"], ["1", "x", "2"]])).toBe(true);
  });

  it("rejects numbers, dates, repeated names, mostly empty rows and a single row", () => {
    expect(looksLikeHeader([["1", "2"], ["3", "4"]])).toBe(false);
    expect(looksLikeHeader([["Ana", "05/12/2026"], ["Luis", "06/12/2026"]])).toBe(false);
    expect(looksLikeHeader([["a", "a"], ["1", "2"]])).toBe(false);
    expect(looksLikeHeader([["a", "", ""], ["1", "2", "3"]])).toBe(false);
    expect(looksLikeHeader([["nombre", "edad"]])).toBe(false);
  });
});

describe("csvToJson", () => {
  it("turns rows into objects with numbers and nulls", () => {
    const result = json("nombre,edad,ciudad\nAna,31,Lima\nLuis,,Quito\n");
    expect(result.data).toEqual([
      { nombre: "Ana", edad: 31, ciudad: "Lima" },
      { nombre: "Luis", edad: null, ciudad: "Quito" },
    ]);
    expect(result).toMatchObject({ rows: 2, columns: 3, delimiter: ",", header: true });
  });

  it("prints readable JSON", () => {
    expect(csvToJson("a,b\n1,x").to === "json" && csvToJson("a,b\n1,x")).toMatchObject({
      text: '[\n  {\n    "a": 1,\n    "b": "x"\n  }\n]',
    });
    expect(csvToJson("1,x\n2,y", { header: false })).toMatchObject({ text: '[\n  [1, "x"],\n  [2, "y"]\n]' });
    expect(csvToJson("")).toMatchObject({ text: "[]", rows: 0 });
  });

  it("reads decimal commas only when commas are not the delimiter", () => {
    expect(json("producto;precio\nPan;1,50\nLeche;3,2").data).toEqual([
      { producto: "Pan", precio: 1.5 },
      { producto: "Leche", precio: 3.2 },
    ]);
    expect(json('producto,precio\nPan,"1,50"').data).toEqual([{ producto: "Pan", precio: "1,50" }]);
  });

  it("keeps codes, thousands and long numbers as text", () => {
    expect(json("dni;telefono;monto;ruc\n01234567;987654321;1.234,50;20123456789012345").data).toEqual([
      { dni: "01234567", telefono: 987654321, monto: "1.234,50", ruc: "20123456789012345" },
    ]);
  });

  it("keeps a column as text when any cell is not a number", () => {
    expect(json("codigo\n12\nA7").data).toEqual([{ codigo: "12" }, { codigo: "A7" }]);
  });

  it("can keep every cell as text", () => {
    const result = csvToJson("a\n1", { numbers: false });
    expect(result.to === "json" && JSON.parse(result.text)).toEqual([{ a: "1" }]);
  });

  it("names empty and repeated headers", () => {
    const result = csvToJson("id,,id\n1,2,3", { header: true });
    expect(result.to === "json" && JSON.parse(result.text)).toEqual([{ id: 1, col2: 2, id_2: 3 }]);
  });

  it("fills short rows and names extra columns", () => {
    expect(json("a,b\n1\n2,3,4").data).toEqual([
      { a: 1, b: null, col3: null },
      { a: 2, b: 3, col3: 4 },
    ]);
  });

  it("uses arrays when there is no header", () => {
    const result = json("1;2\n3;4");
    expect(result.header).toBe(false);
    expect(result.data).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });

  it("follows the chosen delimiter and header", () => {
    const result = csvToJson("a;b\n1;2", { delimiter: ",", header: false });
    expect(result.to === "json" && JSON.parse(result.text)).toEqual([["a;b"], ["1;2"]]);
  });

  it("skips the sep= line", () => {
    expect(json("sep=;\nnombre;edad\nAna;31").data).toEqual([{ nombre: "Ana", edad: 31 }]);
  });
});

describe("readCsv", () => {
  it("keeps cells with line breaks", () => {
    expect(readCsv('nota,autor\n"línea 1\nlínea 2",Ana').rows).toEqual([["línea 1\nlínea 2", "Ana"]]);
  });
});

describe("decodeBytes", () => {
  const encode = (text: string) => new TextEncoder().encode(text);

  it("reads UTF-8 with and without a BOM", () => {
    expect(decodeBytes(encode("año"))).toBe("año");
    expect(decodeBytes(new Uint8Array([0xef, 0xbb, 0xbf, ...encode("año")]))).toBe("año");
  });

  it("reads UTF-16 with a BOM", () => {
    expect(decodeBytes(new Uint8Array([0xff, 0xfe, 0x61, 0x00, 0xf1, 0x00]))).toBe("añ");
    expect(decodeBytes(new Uint8Array([0xfe, 0xff, 0x00, 0x61, 0x00, 0xf1]))).toBe("añ");
  });

  it("falls back to Windows-1252 for old Excel exports", () => {
    expect(decodeBytes(new Uint8Array([0x61, 0xf1, 0x6f, 0x3b, 0x80]))).toBe("año;€");
  });
});

describe("jsonToCsv", () => {
  it("writes a header and a row per object, with CRLF", () => {
    expect(csv('[{"nombre":"Ana","edad":31},{"nombre":"Luis","edad":28}]')).toMatchObject({
      text: "nombre,edad\r\nAna,31\r\nLuis,28",
      rows: 2,
      columns: 2,
    });
  });

  it("joins every key in order of appearance and leaves gaps empty", () => {
    expect(csv('[{"a":1},{"b":2,"a":3}]').text).toBe("a,b\r\n1,\r\n3,2");
  });

  it("flattens nested objects and keeps arrays as JSON", () => {
    expect(csv('[{"id":1,"cliente":{"nombre":"Ana","dir":{"ciudad":"Lima"}},"tags":["a","b"],"extra":{}}]').text).toBe(
      'id,cliente.nombre,cliente.dir.ciudad,tags,extra\r\n1,Ana,Lima,"[""a"",""b""]",{}',
    );
  });

  it("quotes delimiters, quotes, line breaks and edge spaces", () => {
    expect(csv('[{"a":"x;y","b":"say \\"hi\\"","c":"1\\n2","d":" pad","e":"a,b"}]', ";").text).toBe(
      'a;b;c;d;e\r\n"x;y";"say ""hi""";"1\n2";" pad";a,b',
    );
  });

  it("keeps numbers exactly as written", () => {
    expect(csv('[{"precio":1.50,"id":12345678901234567890,"e":1e3}]').text).toBe("precio,id,e\r\n1.50,12345678901234567890,1e3");
  });

  it("writes null as empty and booleans as words", () => {
    expect(csv('[{"a":null,"b":true,"c":false}]').text).toBe("a,b,c\r\n,true,false");
  });

  it("writes arrays of rows and lists of values without a header", () => {
    expect(csv('[["a","b"],[1,2]]')).toMatchObject({ text: "a,b\r\n1,2", rows: 2, columns: 2 });
    expect(csv('["x","y"]')).toMatchObject({ text: "x\r\ny", rows: 2, columns: 1 });
  });

  it("uses the only list of records inside an object", () => {
    expect(csv('{"total":2,"items":[{"id":1},{"id":2}]}')).toMatchObject({ text: "id\r\n1\r\n2", rows: 2, list: "items" });
  });

  it("writes a single object as one row, even with a list of plain values", () => {
    expect(csv('{"nombre":"Ana","tags":["a","b"]}')).toMatchObject({ text: 'nombre,tags\r\nAna,"[""a"",""b""]"', rows: 1 });
  });

  it("reports what it cannot convert", () => {
    expect(jsonToCsv("[]", ",")).toEqual({ to: "csv", problem: "empty" });
    expect(jsonToCsv("[{}]", ",")).toEqual({ to: "csv", problem: "empty" });
    expect(jsonToCsv("42", ",")).toEqual({ to: "csv", problem: "shape" });
    expect(jsonToCsv('[{"a":1},2]', ",")).toEqual({ to: "csv", problem: "mixed" });
    expect(jsonToCsv('[{"a":1},]', ",")).toMatchObject({
      problem: "json",
      error: { problem: "trailingComma", line: 1, column: 9 },
    });
  });

  it("accepts a BOM", () => {
    expect(csv('﻿[{"a":1}]').text).toBe("a\r\n1");
  });

  it("round-trips through csvToJson", () => {
    const there = json('nombre;nota\n"Pérez; Ana";18,5\nLuis;15');
    const back = json(csv(there.text, ";").text);
    expect(back.data).toEqual([
      { nombre: "Pérez; Ana", nota: 18.5 },
      { nombre: "Luis", nota: 15 },
    ]);
  });
});

describe("valueToCsv", () => {
  it("converts values that are already parsed", () => {
    expect(valueToCsv([{ a: 1, b: "x" }], "\t")).toMatchObject({ text: "a\tb\r\n1\tx", rows: 1, columns: 2 });
  });
});

describe("readSource", () => {
  it("picks the direction from the text", () => {
    expect(looksLikeJson('  [{"a":1}]')).toBe(true);
    expect(looksLikeJson("﻿{}")).toBe(true);
    expect(looksLikeJson("a,b")).toBe(false);
    expect(readSource('[{"a":1}]', { output: ";" })).toMatchObject({ from: "json", csv: "a\r\n1" });
    expect(readSource("a;b\n1;2", { output: "," })).toMatchObject({ from: "csv", delimiter: ";" });
  });

  it("gives the same table for a CSV and for its JSON", () => {
    const csv = readSource("nombre,total\nAna,12.5\nLuis,8", { output: "," });
    expect(csv).toMatchObject({ from: "csv", grid: { names: ["nombre", "total"], rows: [["Ana", 12.5], ["Luis", 8]] } });
    const json = readSource('{"filas":[{"nombre":"Ana","total":12.5},{"nombre":"Luis","total":8}]}', { output: ";" });
    expect(json).toMatchObject({
      from: "json",
      list: "filas",
      grid: { names: ["nombre", "total"], rows: [["Ana", 12.5], ["Luis", 8]] },
      csv: "nombre;total\r\nAna;12.5\r\nLuis;8",
    });
    expect(json.from === "json" && "json" in json && json.json.startsWith('{\n  "filas": [')).toBe(true);
  });

  it("points at the broken spot of an invalid JSON", () => {
    expect(readSource('[{"a":1},]', { output: "," })).toMatchObject({ from: "json", problem: "json", error: { line: 1 } });
    expect(readSource("[]", { output: "," })).toMatchObject({ from: "json", problem: "empty" });
  });
});

describe("outputDelimiter", () => {
  it("uses semicolons where decimals use commas", () => {
    expect(outputDelimiter("es-AR")).toBe(";");
    expect(outputDelimiter("es-CO")).toBe(";");
    expect(outputDelimiter("pt-BR")).toBe(";");
    expect(outputDelimiter("es-MX")).toBe(",");
    expect(outputDelimiter("es-PE")).toBe(",");
    expect(outputDelimiter("en-US")).toBe(",");
  });
});

describe("outputName", () => {
  it("keeps the base name and changes the extension", () => {
    expect(outputName("ventas 2026.csv", "json", "datos")).toBe("ventas 2026.json");
    expect(outputName("clientes.json", "csv", "datos")).toBe("clientes.csv");
    expect(outputName(null, "csv", "dados")).toBe("dados.csv");
  });
});
