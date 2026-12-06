import { DownloadIcon, FileSpreadsheetIcon, XIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileList, FileRow } from "~/components/file-list";
import { OpenFile } from "~/components/open-file";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { describeJsonError } from "~/lib/json-problems";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { preview } from "~/lib/text";
import { useWorkerJob } from "~/lib/worker-job";
import {
  type Conversion,
  decodeBytes,
  type Delimiter,
  delimiters,
  looksLikeJson,
  outputDelimiter,
  outputName,
} from "./logic";
import type { Job } from "./worker";

const accept = ".csv,.tsv,.txt,.json,text/csv,text/plain,text/tab-separated-values,application/json";
const editableSize = 1_000_000;

function createWorker() {
  return new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
}

const texts = {
  es: {
    label: "CSV o JSON",
    placeholder: "Pega tu CSV o JSON aquí",
    notText: "Elige un archivo .csv o .json.",
    unreadable: "No se pudo abrir ese archivo.",
    delimiter: "Separador",
    delimiters: { ",": "Coma", ";": "Punto y coma", "\t": "Tabulación", "|": "Barra vertical" },
    header: "Primera fila como encabezado",
    directions: { json: "CSV a JSON", csv: "JSON a CSV" },
    rows: (count: number, number: string) => (count === 1 ? "1 fila" : `${number} filas`),
    columns: (count: number, number: string) => (count === 1 ? "1 columna" : `${number} columnas`),
    list: (name: string) => `de «${name}»`,
    problems: {
      json: "Este JSON no es válido.",
      shape: "Para pasarlo a CSV, el JSON tiene que ser una lista de objetos.",
      mixed: "La lista mezcla objetos con otros valores. Deja solo objetos para pasarla a CSV.",
      empty: "La lista está vacía: no hay filas que pasar a CSV.",
    },
    failed: "No se pudo convertir",
    converting: "Convirtiendo…",
    result: "Resultado",
    download: (to: string) => `Descargar .${to}`,
    remove: "Quitar",
    cut: "Aquí se ve solo el comienzo. Copia o descarga el resultado completo.",
    file: "datos",
  },
  pt: {
    label: "CSV ou JSON",
    placeholder: "Cole seu CSV ou JSON aqui",
    notText: "Escolha um arquivo .csv ou .json.",
    unreadable: "Não foi possível abrir esse arquivo.",
    delimiter: "Separador",
    delimiters: { ",": "Vírgula", ";": "Ponto e vírgula", "\t": "Tabulação", "|": "Barra vertical" },
    header: "Primeira linha como cabeçalho",
    directions: { json: "CSV para JSON", csv: "JSON para CSV" },
    rows: (count: number, number: string) => (count === 1 ? "1 linha" : `${number} linhas`),
    columns: (count: number, number: string) => (count === 1 ? "1 coluna" : `${number} colunas`),
    list: (name: string) => `de «${name}»`,
    problems: {
      json: "Este JSON não é válido.",
      shape: "Para virar CSV, o JSON precisa ser uma lista de objetos.",
      mixed: "A lista mistura objetos com outros valores. Deixe só objetos para convertê-la em CSV.",
      empty: "A lista está vazia: não há linhas para converter em CSV.",
    },
    failed: "Não foi possível converter",
    converting: "Convertendo…",
    result: "Resultado",
    download: (to: string) => `Baixar .${to}`,
    remove: "Remover",
    cut: "Aqui aparece só o começo. Copie ou baixe o resultado completo.",
    file: "dados",
  },
  en: {
    label: "CSV or JSON",
    placeholder: "Paste your CSV or JSON here",
    notText: "Choose a .csv or .json file.",
    unreadable: "That file couldn't be opened.",
    delimiter: "Delimiter",
    delimiters: { ",": "Comma", ";": "Semicolon", "\t": "Tab", "|": "Pipe" },
    header: "First row is the header",
    directions: { json: "CSV to JSON", csv: "JSON to CSV" },
    rows: (count: number, number: string) => (count === 1 ? "1 row" : `${number} rows`),
    columns: (count: number, number: string) => (count === 1 ? "1 column" : `${number} columns`),
    list: (name: string) => `from “${name}”`,
    problems: {
      json: "This JSON isn't valid.",
      shape: "To become a CSV, the JSON has to be a list of objects.",
      mixed: "The list mixes objects with other values. Leave only objects to turn it into a CSV.",
      empty: "The list is empty: there are no rows to turn into a CSV.",
    },
    failed: "Couldn't convert",
    converting: "Converting…",
    result: "Result",
    download: (to: string) => `Download .${to}`,
    remove: "Remove",
    cut: "Only the beginning is shown here. Copy or download the full result.",
    file: "data",
  },
};

type Source = { name: string; size: number; editable: boolean };

export default function CsvJson({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const [text, setText] = useState("");
  const [file, setFile] = useState<Source | null>(null);
  const [delimiter, setDelimiter] = useState<Delimiter | null>(null);
  const [output, setOutput] = useState<Delimiter | null>(null);
  const [header, setHeader] = useState<boolean | null>(null);
  const [fileProblem, setFileProblem] = useState<"notText" | "unreadable" | null>(null);
  const toCsv = looksLikeJson(text);
  const outputChoice = output ?? outputDelimiter(locale);
  const job = useMemo(
    () => (text.trim() ? { text, delimiter, header, output: outputChoice } : null),
    [text, delimiter, header, outputChoice],
  );
  const done = useWorkerJob<Job, Conversion>(createWorker, job, text.length < 200_000 ? 0 : 150);
  const shown = text.trim() ? done : null;
  const current = shown !== null && shown.job === job;
  const result = shown?.result;
  const read = result?.to === "json" ? result : null;
  const written = result && "text" in result ? result : null;
  const failure = result && !("text" in result) ? result : null;
  const display = useMemo(() => {
    if (!written) return null;
    const cut = preview(written.text);
    return { text: written.to === "csv" ? cut.text.replace(/\r\n?/g, "\n") : cut.text, cut: cut.cut };
  }, [written]);
  const shownDelimiter = toCsv ? outputChoice : (delimiter ?? read?.delimiter ?? ",");

  function change(next: string) {
    setText(next);
    setFileProblem(null);
    if (!next.trim()) {
      setFile(null);
      setDelimiter(null);
      setHeader(null);
    }
  }

  async function open(chosen: File) {
    const bytes = await chosen.arrayBuffer().catch(() => null);
    if (bytes === null) {
      setFileProblem("unreadable");
      return;
    }
    const content = decodeBytes(new Uint8Array(bytes));
    const editable = content.length <= editableSize;
    change(editable ? content.replace(/\r\n?/g, "\n") : content);
    setDelimiter(null);
    setHeader(null);
    setFile({ name: chosen.name, size: chosen.size, editable });
  }

  function download() {
    if (!written) return;
    const name = outputName(file?.name ?? null, written.to, t.file);
    saveBlob(
      written.to === "csv"
        ? new Blob(["﻿", written.text], { type: "text/csv;charset=utf-8" })
        : new Blob([written.text], { type: "application/json" }),
      name,
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2.5">
          <Label htmlFor={`${id}-delimiter`} className="font-normal text-muted-foreground">
            {t.delimiter}
          </Label>
          <Select
            items={delimiters.map((value) => ({ value, label: t.delimiters[value] }))}
            value={shownDelimiter}
            onValueChange={(next: Delimiter | null) => {
              if (!next) return;
              if (toCsv) setOutput(next);
              else setDelimiter(next);
            }}
          >
            <SelectTrigger id={`${id}-delimiter`} size="sm">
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
        </div>
        {!toCsv && (
          <Label className="flex w-fit items-center gap-2 font-normal">
            <Checkbox
              checked={header ?? read?.header ?? true}
              onCheckedChange={(checked) => setHeader(checked === true)}
            />
            {t.header}
          </Label>
        )}
        <OpenFile
          lang={lang}
          accept={accept}
          onFile={open}
          onReject={() => setFileProblem("notText")}
          className="ml-auto"
        />
      </div>
      {fileProblem && (
        <p role="alert" className="text-sm text-destructive">
          {t[fileProblem]}
        </p>
      )}
      {file && !file.editable ? (
        <FileList>
          <FileRow icon={<FileSpreadsheetIcon />} name={file.name} meta={formatBytes(file.size, locale)}>
            <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${file.name}`} onClick={() => change("")}>
              <XIcon />
            </Button>
          </FileRow>
        </FileList>
      ) : (
        <div>
          <label htmlFor={id} className="sr-only">
            {t.label}
          </label>
          <Textarea
            id={id}
            value={text}
            onChange={(event) => change(event.target.value)}
            placeholder={t.placeholder}
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            aria-invalid={result && !written ? true : undefined}
            aria-describedby={result ? `${id}-status` : undefined}
            className="h-64 resize-y p-4 font-mono text-[13px] leading-relaxed field-sizing-fixed [tab-size:4] md:text-[13px]"
          />
        </div>
      )}
      {!current && !result && text.length > 300_000 && <p className="text-sm text-muted-foreground">{t.converting}</p>}
      {result && (
        <div className="grid gap-3">
          <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p id={`${id}-status`} aria-live="polite" className="flex min-w-0 items-start gap-2 text-pretty">
              {written ? (
                <span className="tabular-nums">
                  <span className="font-medium">{t.directions[written.to]}</span>
                  <span className="text-muted-foreground">
                    {" · "}
                    {t.rows(written.rows, formatNumber(written.rows, locale))}
                    {written.to === "csv" && written.list ? ` ${t.list(written.list)}` : ""}
                    {" · "}
                    {t.columns(written.columns, formatNumber(written.columns, locale))}
                    {!current && ` · ${t.converting}`}
                  </span>
                </span>
              ) : (
                failure && (
                  <>
                    <span aria-hidden="true" className="pt-0.5">
                      <StatusMark ok={false} label={t.failed} />
                    </span>
                    <span>{failure.error ? describeJsonError(lang, failure.error) : t.problems[failure.problem]}</span>
                  </>
                )
              )}
            </p>
            {written && (
              <div className="flex gap-2">
                <CopyButton lang={lang} value={current ? written.text : ""} />
                <Button variant="outline" disabled={!current} onClick={download}>
                  <DownloadIcon />
                  {t.download(written.to)}
                </Button>
              </div>
            )}
          </div>
          {display && (
            <>
              <Textarea
                readOnly
                aria-label={t.result}
                value={display.text}
                wrap="off"
                spellCheck={false}
                className="max-h-96 min-h-24 resize-y p-4 font-mono text-[13px] leading-relaxed [tab-size:4] md:text-[13px]"
              />
              {display.cut && <p className="text-sm text-muted-foreground">{t.cut}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
