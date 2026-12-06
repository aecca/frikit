import en from "~/i18n/en";
import type { AgentTool } from "~/lib/agent";
import { describeJsonError } from "~/lib/json-problems";
import type { Lang } from "~/lib/paths";
import { type Conversion, type CsvProblem, type Delimiter, delimiters, jsonToCsv, readCsv, tableData, valueToCsv } from "./logic";

const delimiterSchema = { type: "string", enum: [...delimiters] };

const problems: Record<CsvProblem, string> = {
  json: "The JSON is not valid.",
  shape: "The JSON has to be a list of objects, a list of rows or an object holding one list of objects.",
  mixed: "The list mixes objects with other values. Pass a list with only objects or only rows.",
  empty: "The list is empty, so there are no rows to write.",
};

function delimiterOf(value: unknown, fallback: Delimiter | undefined) {
  if (value === undefined) return { delimiter: fallback };
  const delimiter = delimiters.find((candidate) => candidate === value);
  return delimiter ? { delimiter } : { error: 'Set delimiter to ",", ";", "\\t" or "|", or leave it out.' };
}

function csvResult(result: Conversion) {
  if ("problem" in result) {
    return { error: result.error ? `${problems.json} ${describeJsonError(en.jsonProblems, result.error)}` : problems[result.problem] };
  }
  return { csv: result.text, rows: result.rows, columns: result.columns, ...(result.to === "csv" && result.list ? { list: result.list } : {}) };
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "csv_to_json",
      description:
        "Converts CSV text into JSON data. Detects the delimiter (comma, semicolon, tab or pipe) and whether the first row is a header unless you set them. Quoted cells may hold delimiters and line breaks. Columns whose cells are all plain numbers become numbers (empty cells become null); codes with leading zeros and numbers longer than 15 digits stay text. Returns { data, rows, columns, delimiter, header }, where data is a list of objects keyed by the header, or a list of rows when there is no header.",
      input: {
        type: "object",
        properties: {
          csv: { type: "string", description: "The CSV text." },
          delimiter: { ...delimiterSchema, description: "The delimiter between cells. Leave it out to detect it." },
          header: { type: "boolean", description: "Whether the first row holds the column names. Leave it out to detect it." },
          numbers: { type: "boolean", default: true, description: "Turn number columns into numbers. False keeps every cell as text." },
        },
        required: ["csv"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.csv !== "string") return { error: "Pass the CSV text in csv, as a string." };
        const chosen = delimiterOf(input.delimiter, undefined);
        if ("error" in chosen) return chosen;
        if (input.header !== undefined && typeof input.header !== "boolean") {
          return { error: "Set header to true or false, or leave it out." };
        }
        const table = readCsv(input.csv, { delimiter: chosen.delimiter, header: input.header, numbers: input.numbers !== false });
        return {
          data: tableData(table),
          rows: table.rows.length,
          columns: table.names.length,
          delimiter: table.delimiter,
          header: table.header,
        };
      },
    },
    {
      name: "json_to_csv",
      description:
        "Converts JSON into CSV text. Takes a list of objects (one row each, with a header made of every key; nested objects become columns like address.city and lists stay as JSON in their cell), a list of rows, or an object holding one list of objects. Cells with the delimiter, quotes or line breaks are quoted, and rows end with CRLF. Returns { csv, rows, columns } plus list, the name of the list it used when the JSON was an object.",
      input: {
        type: "object",
        properties: {
          json: { description: "The JSON text, or the data itself as a list or an object." },
          delimiter: { ...delimiterSchema, default: ",", description: "The delimiter between cells. Use ; for Excel where decimals use a comma." },
        },
        required: ["json"],
      },
      readOnly: true,
      run: (input) => {
        if (input.json === undefined) return { error: "Pass the JSON in json, as text or as a list of objects." };
        const chosen = delimiterOf(input.delimiter, ",");
        if ("error" in chosen) return chosen;
        const delimiter = chosen.delimiter ?? ",";
        return csvResult(typeof input.json === "string" ? jsonToCsv(input.json, delimiter) : valueToCsv(input.json, delimiter));
      },
    },
  ];
}
