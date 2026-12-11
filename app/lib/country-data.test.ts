import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { countries as holidayCountries } from "~/tools/business-days/logic";
import { procedureIds } from "~/tools/ready-to-submit/procedures";
import { countries as vatCountries } from "~/tools/vat-calculator/logic";
import { dataFiles, type DataPath, type Entry, type HolidayFile, isDataPath, readData, sourcesOf, today } from "./country-data";

const folder = new URL("../../data/", import.meta.url);

const onDisk = readdirSync(folder, { recursive: true, encoding: "utf8" })
  .map((path) => path.split("\\").join("/"))
  .filter((path) => path.endsWith(".json"))
  .sort();

const registered = Object.keys(dataFiles).sort() as DataPath[];

function read<P extends DataPath>(path: P) {
  return readData(path, JSON.parse(readFileSync(new URL(path, folder), "utf8")));
}

function entriesOf(path: DataPath): Entry<unknown>[] {
  return Object.values(read(path) as Record<string, Entry<unknown>[]>).flat();
}

function foldersWith(file: string) {
  return registered.filter((path) => path.endsWith(`/${file}`)).map((path) => path.slice(0, path.indexOf("/")));
}

const usuallyPublishedBy: Record<string, string> = {
  "ar/holidays.json calendar": "01-01",
  "br/holidays.json calendar": "01-01",
  "cl/holidays.json calendar": "01-01",
  "co/holidays.json calendar": "01-01",
  "co/income-tax.json uvt": "01-01",
  "ec/holidays.json calendar": "01-01",
  "ec/income-tax.json basicBasket": "03-01",
  "ec/income-tax.json brackets": "01-01",
  "mx/holidays.json calendar": "01-01",
  "pe/holidays.json calendar": "01-01",
  "pe/income-tax.json feeSuspensionLimit": "01-01",
  "pe/income-tax.json uit": "01-01",
  "pe/tax-calendar.json published": "02-01",
  "uy/holidays.json calendar": "01-01",
  "uy/income-tax.json bpc": "02-01",
  "uy/labor.json aguinaldoPayBy": "07-01",
};

function lastYears(): [string, number][] {
  const yearly = registered
    .filter((path) => !path.endsWith("/holidays.json"))
    .flatMap((path) =>
      Object.entries(read(path) as Record<string, Entry<unknown>[]>).flatMap(([field, items]): [string, number][] => {
        const years = items.map((item) => item.year);
        return years.every((year) => year !== undefined) ? [[`${path} ${field}`, Math.max(...years)]] : [];
      }),
    );
  const holidays = foldersWith("holidays.json").map((country): [string, number] => [
    `${country}/holidays.json calendar`,
    (read(`${country}/holidays.json` as DataPath) as HolidayFile).calendar[0].value.lastYear,
  ]);
  const sunat = Math.max(...read("pe/tax-calendar.json").published.map(({ value }) => value));
  return [...yearly, ...holidays, ["pe/tax-calendar.json published", sunat]];
}

const sample = { vat: [{ value: { tax: "IVA", rate: 18, inPrice: false }, source: "https://example.gob.pe/igv", checked: "2026-01-02" }] };

describe("country data", () => {
  it("has a reader for every file in data/ and a file for every reader", () => {
    expect(onDisk.filter((path) => !isDataPath(path))).toEqual([]);
    expect(onDisk).toEqual(registered);
  });

  it("reads every file", () => {
    for (const path of registered) expect(() => read(path), path).not.toThrow();
  });

  it("gives every value an https source and a check date that is real and not in the future", () => {
    for (const path of registered) {
      for (const entry of entriesOf(path)) {
        for (const source of sourcesOf(entry)) expect(new URL(source).protocol, `${path} ${source}`).toBe("https:");
        if (entry.checked !== null) expect(entry.checked <= today(), `${path} ${entry.checked}`).toBe(true);
      }
    }
  });

  it("refuses unknown fields, plain http, impossible dates and missing parts", () => {
    const entry = sample.vat[0];
    expect(() => readData("pe/vat.json", sample)).not.toThrow();
    expect(() => readData("pe/vat.json", { vat: [{ ...entry, extra: 1 }] })).toThrow("data/pe/vat.json.vat[0].extra: unknown field");
    expect(() => readData("pe/vat.json", { vat: [{ ...entry, value: { ...entry.value, rates: 18 } }] })).toThrow("unknown field");
    expect(() => readData("pe/vat.json", { vat: [{ ...entry, source: "http://example.gob.pe/igv" }] })).toThrow("expected an https link");
    expect(() => readData("pe/vat.json", { vat: [{ ...entry, checked: "2026-02-30" }] })).toThrow("expected a real date");
    expect(() => readData("pe/vat.json", { vat: [{ value: entry.value, source: entry.source }] })).toThrow("checked: missing");
    expect(() => readData("pe/vat.json", { vat: [{ ...entry, from: "2026-01-01" }, entry] })).toThrow("from oldest to newest");
  });

  it("matches the procedures, VAT countries and holiday calendars the tools offer", () => {
    const procedures = foldersWith("procedures.json").flatMap((country) =>
      Object.keys(read(`${country}/procedures.json` as DataPath)).map((id) => {
        expect(id.startsWith(`${country}-`), id).toBe(true);
        return id;
      }),
    );
    expect(procedures.sort()).toEqual([...procedureIds].sort());
    expect(foldersWith("vat.json")).toEqual([...vatCountries]);
    expect(foldersWith("holidays.json")).toEqual([...holidayCountries]);
  });

  it("has this year's values once their sources usually publish them", () => {
    const year = Number(today().slice(0, 4));
    const covered = lastYears();
    expect(covered.map(([name]) => name).sort()).toEqual(Object.keys(usuallyPublishedBy).sort());
    const missing = covered.filter(([name, last]) => last < year && today() >= `${year}-${usuallyPublishedBy[name]}`);
    expect(missing.map(([name]) => name)).toEqual([]);
  });
});
