import {
  DownloadIcon,
  EyeIcon,
  FileCheckIcon,
  FileSpreadsheetIcon,
  FileWarningIcon,
  ReceiptTextIcon,
  XIcon,
} from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useId, useMemo, useRef, useState } from "react";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { saveBlob } from "~/lib/download";
import { baseName, zipFiles } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob } from "~/lib/pdf-edit";
import { vocabulary } from "./labels";
import { type Entry, readInvoiceFile, repeatedInvoices } from "./logic";
import type { Invoice, ReadProblem, ReadResult, Receipt } from "./model";
import { invoicePdf } from "./pdf";
import { invoiceSheets } from "./sheets";
import { documentTitle, type Field, fileStem, invoiceSummary, invoiceView, type InvoiceView } from "./view";
import { writeXlsx } from "./xlsx";

type Item = { id: string; name: string; container?: string; result?: ReadResult };

type InvoiceItem = Item & { result: { kind: "invoice"; invoice: Invoice } };

type Texts = {
  summary: (count: string, total: number) => string;
  reading: string;
  view: string;
  remove: string;
  duplicate: string;
  pdf: string;
  allPdf: string;
  excel: string;
  preparing: string;
  done: (name: string) => string;
  failed: string;
  problems: Record<ReadProblem, string>;
  receipt: (receipt: Receipt) => string;
  zipName: string;
  excelName: string;
};

const texts: Record<Lang, Texts> = {
  es: {
    summary: (count, total) =>
      total === 0 ? "Ningún comprobante para mostrar." : `${count} ${total === 1 ? "comprobante" : "comprobantes"}`,
    reading: "Leyendo…",
    view: "Ver",
    remove: "Quitar",
    duplicate: "Repetido",
    pdf: "Descargar PDF",
    allPdf: "Descargar todo en PDF",
    excel: "Descargar en Excel",
    preparing: "Preparando…",
    done: (name) => `Listo: ${name}`,
    failed: "No pudimos crear el archivo. Vuelve a intentarlo.",
    problems: {
      broken: "No pudimos leer este XML: está incompleto o dañado. Pide que te lo envíen de nuevo.",
      unknown: "No lo reconocemos como factura de Perú, México o Colombia. Revisa que sea el XML de la factura.",
      old: "Usa una versión antigua del formato que no podemos leer.",
      brokenZip: "No pudimos abrir este ZIP: está dañado. Pide que te lo envíen de nuevo.",
      emptyZip: "Este ZIP no tiene archivos XML. Revisa que traiga la factura en XML.",
      tooBig: "Pesa demasiado para ser una factura. Revisa que sea el archivo correcto.",
    },
    receipt: (receipt) => {
      const status =
        receipt.authority === "DIAN"
          ? { accepted: "validado", observed: "validado", rejected: "rechazado", other: "sin resultado claro" }
          : { accepted: "aceptado", observed: "aceptado con observaciones", rejected: "rechazado", other: "sin resultado claro" };
      const intro =
        receipt.authority === "DIAN"
          ? "Respuesta de la DIAN, no es la factura."
          : "Constancia de recepción de SUNAT, no es la factura.";
      return `${intro} ${receipt.reference ? `${receipt.reference}: ` : ""}${status[receipt.status]}.`;
    },
    zipName: "facturas-pdf.zip",
    excelName: "facturas.xlsx",
  },
  pt: {
    summary: (count, total) =>
      total === 0 ? "Nenhum documento para mostrar." : `${count} ${total === 1 ? "documento" : "documentos"}`,
    reading: "Lendo…",
    view: "Ver",
    remove: "Remover",
    duplicate: "Repetido",
    pdf: "Baixar PDF",
    allPdf: "Baixar tudo em PDF",
    excel: "Baixar em Excel",
    preparing: "Preparando…",
    done: (name) => `Pronto: ${name}`,
    failed: "Não conseguimos criar o arquivo. Tente de novo.",
    problems: {
      broken: "Não conseguimos ler este XML: está incompleto ou danificado. Peça para enviarem de novo.",
      unknown: "Não reconhecemos como fatura do Peru, do México ou da Colômbia. Verifique se é o XML da fatura.",
      old: "Usa uma versão antiga do formato que não conseguimos ler.",
      brokenZip: "Não conseguimos abrir este ZIP: está danificado. Peça para enviarem de novo.",
      emptyZip: "Este ZIP não tem arquivos XML. Verifique se ele traz a fatura em XML.",
      tooBig: "É grande demais para ser uma fatura. Verifique se é o arquivo certo.",
    },
    receipt: (receipt) => {
      const status =
        receipt.authority === "DIAN"
          ? { accepted: "validado", observed: "validado", rejected: "rejeitado", other: "sem resultado claro" }
          : { accepted: "aceito", observed: "aceito com observações", rejected: "rejeitado", other: "sem resultado claro" };
      const intro =
        receipt.authority === "DIAN"
          ? "Resposta da DIAN, não é a fatura."
          : "Comprovante de recebimento da SUNAT, não é a fatura.";
      return `${intro} ${receipt.reference ? `${receipt.reference}: ` : ""}${status[receipt.status]}.`;
    },
    zipName: "faturas-pdf.zip",
    excelName: "faturas.xlsx",
  },
  en: {
    summary: (count, total) => (total === 0 ? "No documents to show." : `${count} ${total === 1 ? "document" : "documents"}`),
    reading: "Reading…",
    view: "View",
    remove: "Remove",
    duplicate: "Repeated",
    pdf: "Download PDF",
    allPdf: "Download all as PDF",
    excel: "Download as Excel",
    preparing: "Preparing…",
    done: (name) => `Done: ${name}`,
    failed: "We couldn't create the file. Please try again.",
    problems: {
      broken: "We couldn't read this XML: it's incomplete or damaged. Ask for it to be sent again.",
      unknown: "We don't recognize it as an invoice from Peru, Mexico or Colombia. Check that it's the invoice's XML.",
      old: "It uses an old version of the format that we can't read.",
      brokenZip: "We couldn't open this ZIP: it's damaged. Ask for it to be sent again.",
      emptyZip: "This ZIP has no XML files. Check that it includes the invoice's XML.",
      tooBig: "It's too big to be an invoice. Check that it's the right file.",
    },
    receipt: (receipt) => {
      const status =
        receipt.authority === "DIAN"
          ? { accepted: "validated", observed: "validated", rejected: "rejected", other: "no clear result" }
          : { accepted: "accepted", observed: "accepted with observations", rejected: "rejected", other: "no clear result" };
      const intro = receipt.authority === "DIAN" ? "DIAN's response, not the invoice." : "SUNAT's receipt, not the invoice.";
      return `${intro} ${receipt.reference ? `${receipt.reference}: ` : ""}${status[receipt.status]}.`;
    },
    zipName: "invoices-pdf.zip",
    excelName: "invoices.xlsx",
  },
};

function isInvoice(item: Item): item is InvoiceItem {
  return item.result?.kind === "invoice";
}

function pdfName(item: InvoiceItem) {
  return `${fileStem(item.result.invoice, baseName(item.name))}.pdf`;
}

function Fields({ fields }: { fields: Field[] }) {
  return (
    <dl className="grid grid-cols-1 gap-y-2.5 sm:grid-cols-[minmax(9rem,13rem)_minmax(0,1fr)] sm:gap-x-6">
      {fields.map((field, index) => (
        <div key={index} className="grid grid-cols-1 gap-0.5 sm:col-span-2 sm:grid-cols-subgrid">
          <dt className="text-sm text-muted-foreground">{field.label}</dt>
          <dd className="break-words tabular-nums">
            {field.value}
            {field.detail && <span className="block text-sm text-muted-foreground">{field.detail}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid grid-cols-1 content-start gap-3">
      <h3 id={id} className="font-semibold">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Party({ party }: { party: InvoiceView["seller"] }) {
  return (
    <Section title={party.title}>
      <div className="grid grid-cols-1 gap-1.5">
        {party.name && <p className="font-medium break-words">{party.name}</p>}
        {party.fields.length > 0 && (
          <dl className="grid grid-cols-1 gap-1 text-sm">
            {party.fields.map((field, index) => (
              <div key={index} className="flex flex-wrap gap-x-2">
                <dt className="text-muted-foreground">{field.label}</dt>
                <dd className="min-w-0 break-words tabular-nums">{field.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Section>
  );
}

function Items({ view, lang }: { view: InvoiceView; lang: Lang }) {
  const vocab = vocabulary[lang];
  const { columns } = view;
  return (
    <Section title={vocab.sections.items}>
      <table className="hidden w-full text-sm sm:table">
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-medium">
              {vocab.description}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {vocab.quantity}
            </th>
            {columns.unit && (
              <th scope="col" className="px-3 py-2 font-medium">
                {vocab.unit}
              </th>
            )}
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {vocab.unitPrice}
            </th>
            {columns.discount && (
              <th scope="col" className="px-3 py-2 text-right font-medium">
                {vocab.discount}
              </th>
            )}
            <th scope="col" className="py-2 pl-3 text-right font-medium">
              {vocab.amount}
            </th>
          </tr>
        </thead>
        <tbody>
          {view.lines.map((line, index) => (
            <tr key={index} className="border-b align-top last:border-0">
              <td className="py-2.5 pr-3">
                {line.code && <span className="block text-[13px] text-muted-foreground">{line.code}</span>}
                <span className="break-words whitespace-pre-line">{line.description}</span>
              </td>
              <td className="px-3 py-2.5 text-right tabular-nums">{line.quantity}</td>
              {columns.unit && <td className="px-3 py-2.5">{line.unit}</td>}
              <td className="px-3 py-2.5 text-right tabular-nums">{line.unitPrice}</td>
              {columns.discount && <td className="px-3 py-2.5 text-right tabular-nums">{line.discount}</td>}
              <td className="py-2.5 pl-3 text-right whitespace-nowrap tabular-nums">
                {line.amount}
                {line.free && <span className="block text-[13px] text-muted-foreground">{vocab.free}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="divide-y sm:hidden">
        {view.lines.map((line, index) => (
          <li key={index} className="grid grid-cols-1 gap-1.5 py-3 first:pt-0">
            <p className="break-words whitespace-pre-line">{line.description}</p>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5 text-sm">
              {line.code && (
                <>
                  <dt className="text-muted-foreground">{vocab.code}</dt>
                  <dd className="text-right break-words">{line.code}</dd>
                </>
              )}
              {line.quantity && (
                <>
                  <dt className="text-muted-foreground">{vocab.quantity}</dt>
                  <dd className="text-right tabular-nums">{line.unit ? `${line.quantity} · ${line.unit}` : line.quantity}</dd>
                </>
              )}
              {line.unitPrice && (
                <>
                  <dt className="text-muted-foreground">{vocab.unitPrice}</dt>
                  <dd className="text-right tabular-nums">{line.unitPrice}</dd>
                </>
              )}
              {line.discount && (
                <>
                  <dt className="text-muted-foreground">{vocab.discount}</dt>
                  <dd className="text-right tabular-nums">{line.discount}</dd>
                </>
              )}
              {line.amount && (
                <>
                  <dt className="text-muted-foreground">{vocab.amount}</dt>
                  <dd className="text-right font-medium tabular-nums">
                    {line.free ? `${line.amount} · ${vocab.free}` : line.amount}
                  </dd>
                </>
              )}
            </dl>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Totals({ view, lang }: { view: InvoiceView; lang: Lang }) {
  const main = view.totals.filter((row) => !row.after);
  const after = view.totals.filter((row) => row.after);
  return (
    <Section title={vocabulary[lang].sections.totals}>
      <div className="grid grid-cols-1 gap-4 sm:ml-auto sm:w-full sm:max-w-sm">
        <dl className="grid grid-cols-1 gap-1.5 tabular-nums">
          {main.map((row, index) => (
            <div
              key={index}
              className={row.total ? "mt-1 flex justify-between gap-6 border-t pt-2.5 text-lg font-semibold" : "flex justify-between gap-6"}
            >
              <dt className={row.total ? undefined : "text-muted-foreground"}>{row.label}</dt>
              <dd className="text-right">{row.value}</dd>
            </div>
          ))}
        </dl>
        {after.length > 0 && (
          <dl className="grid grid-cols-1 gap-1 text-sm text-muted-foreground tabular-nums">
            {after.map((row, index) => (
              <div key={index} className="flex justify-between gap-6">
                <dt>{row.label}</dt>
                <dd className="text-right">{row.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Section>
  );
}

function InvoiceDetails({
  view,
  lang,
  heading,
  busy,
  onPdf,
}: {
  view: InvoiceView;
  lang: Lang;
  heading: RefObject<HTMLHeadingElement | null>;
  busy: boolean;
  onPdf: () => void;
}) {
  const t = texts[lang];
  const vocab = vocabulary[lang];
  const id = useId();
  return (
    <article aria-labelledby={id} className="rounded-xl border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 border-b p-5 sm:p-6">
        <div className="min-w-0">
          <h2 id={id} ref={heading} tabIndex={-1} className="text-xl font-semibold tracking-tight break-words outline-none">
            {view.title}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{view.origin}</p>
          {view.status && (
            <p className="mt-3 flex items-center gap-2 text-sm">
              <span aria-hidden="true">
                <StatusMark ok={view.status.ok} label={view.status.text} />
              </span>
              {view.status.text}
            </p>
          )}
          {view.warning && <p className="mt-3 text-sm text-destructive">{view.warning}</p>}
        </div>
        <Button disabled={busy} onClick={onPdf}>
          <DownloadIcon />
          {t.pdf}
        </Button>
      </header>
      <div className="grid grid-cols-1 gap-8 p-5 sm:p-6">
        {view.facts.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            {view.facts.map((field, index) => (
              <div key={index} className="min-w-0">
                <dt className="text-sm text-muted-foreground">{field.label}</dt>
                <dd className="break-words">{field.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
          <Party party={view.seller} />
          <Party party={view.buyer} />
        </div>
        {view.lines.length > 0 && <Items view={view} lang={lang} />}
        {view.totals.length > 0 && <Totals view={view} lang={lang} />}
        {view.terms.length > 0 && (
          <Section title={vocab.sections.payment}>
            <Fields fields={view.terms} />
          </Section>
        )}
        {view.payments.length > 0 && (
          <Section title={vocab.sections.payments}>
            <div className="grid grid-cols-1 gap-6">
              {view.payments.map((payment, index) => (
                <div key={index} className="grid grid-cols-1 gap-3">
                  <h4 className="font-medium">{payment.title}</h4>
                  <Fields fields={payment.fields} />
                  {payment.documents.map((document, documentIndex) => (
                    <div key={documentIndex} className="grid grid-cols-1 gap-3 pt-2">
                      <h5 className="font-medium break-words">{document.title}</h5>
                      <Fields fields={document.fields} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </Section>
        )}
        {view.references.length > 0 && (
          <Section title={vocab.sections.references}>
            <Fields fields={view.references} />
          </Section>
        )}
        {view.notes.length > 0 && (
          <Section title={vocab.sections.notes}>
            <div className="grid grid-cols-1 gap-2">
              {view.notes.map((note, index) => (
                <p key={index} className="break-words whitespace-pre-line">
                  {note}
                </p>
              ))}
            </div>
          </Section>
        )}
        {view.ids.length > 0 && (
          <Section title={vocab.sections.ids}>
            <Fields fields={view.ids} />
          </Section>
        )}
      </div>
    </article>
  );
}

export default function InvoiceXml({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusRequest > 0) heading.current?.focus();
  }, [focusRequest]);

  const { unique, repeated } = useMemo(() => {
    const all = items.filter(isInvoice);
    const repeatedIds = repeatedInvoices(all.map((item) => ({ id: item.id, invoice: item.result.invoice })));
    return { unique: all.filter((item) => !repeatedIds.has(item.id)), repeated: repeatedIds };
  }, [items]);

  const invoices = items.filter(isInvoice);
  const selected = invoices.find((item) => item.id === selectedId) ?? invoices[0];
  const view = useMemo(
    () => (selected ? invoiceView(selected.result.invoice, lang, locale) : undefined),
    [selected, lang, locale],
  );
  const reading = items.some((item) => !item.result);

  async function add(files: File[]) {
    setMessage(null);
    const placeholders = files.map((file) => ({ id: crypto.randomUUID(), name: file.name }));
    setItems((current) => [...current, ...placeholders]);
    for (const [index, file] of files.entries()) {
      let entries: Entry[];
      try {
        entries = readInvoiceFile(file.name, new Uint8Array(await file.arrayBuffer()));
      } catch {
        entries = [{ name: file.name, result: { kind: "problem", problem: "broken" } }];
      }
      const added = entries.map((entry) => ({ id: crypto.randomUUID(), ...entry }));
      const placeholder = placeholders[index].id;
      setItems((current) => current.flatMap((item) => (item.id === placeholder ? added : [item])));
    }
  }

  function remove(id: string) {
    setMessage(null);
    setItems((current) => current.filter((item) => item.id !== id));
  }

  function show(id: string) {
    setSelectedId(id);
    setFocusRequest((count) => count + 1);
  }

  async function run(make: () => Promise<{ blob: Blob; name: string }>) {
    setBusy(true);
    setMessage(t.preparing);
    try {
      const { blob, name } = await make();
      saveBlob(blob, name);
      setMessage(t.done(name));
    } catch {
      setMessage(t.failed);
    } finally {
      setBusy(false);
    }
  }

  function downloadPdf(item: InvoiceItem) {
    return run(async () => ({
      blob: pdfBlob(await invoicePdf(item.result.invoice, lang, locale)),
      name: pdfName(item),
    }));
  }

  function downloadAllPdf() {
    return run(async () => {
      const entries: { name: string; data: Uint8Array }[] = [];
      for (const item of unique) entries.push({ name: pdfName(item), data: await invoicePdf(item.result.invoice, lang, locale) });
      return { blob: zipFiles(entries), name: t.zipName };
    });
  }

  function downloadExcel() {
    return run(async () => {
      const bytes = writeXlsx(invoiceSheets(unique.map((item) => ({ file: item.name, invoice: item.result.invoice })), lang));
      return {
        blob: new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        name: t.excelName,
      };
    });
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="xml" multiple onFiles={add} />;

  const removeButton = (item: Item) => (
    <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${item.name}`} onClick={() => remove(item.id)}>
      <XIcon />
    </Button>
  );

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-muted-foreground tabular-nums">
          {reading && unique.length === 0 ? t.reading : t.summary(unique.length.toLocaleString(locale), unique.length)}
        </p>
        <FileDrop lang={lang} kind="xml" multiple compact onFiles={add} />
      </div>
      <FileList>
        {items.map((item) => {
          const result = item.result;
          if (!result) {
            return (
              <FileRow key={item.id} icon={<ReceiptTextIcon />} name={item.name} meta={t.reading}>
                {removeButton(item)}
              </FileRow>
            );
          }
          if (result.kind === "invoice") {
            const invoice = result.invoice;
            const summary = invoiceSummary(invoice, lang, locale);
            const isSelected = selected?.id === item.id;
            return (
              <FileRow
                key={item.id}
                icon={<ReceiptTextIcon />}
                name={invoice.seller.name ?? item.name}
                meta={repeated.has(item.id) ? `${summary} · ${t.duplicate}` : summary}
              >
                {invoices.length > 1 && (
                  <Button
                    variant={isSelected ? "secondary" : "ghost"}
                    size="icon-sm"
                    aria-pressed={isSelected}
                    aria-label={`${t.view}: ${documentTitle(invoice, lang)}`}
                    onClick={() => show(item.id)}
                  >
                    <EyeIcon />
                  </Button>
                )}
                {removeButton(item)}
              </FileRow>
            );
          }
          if (result.kind === "receipt") {
            return (
              <FileRow
                key={item.id}
                icon={<FileCheckIcon />}
                name={item.name}
                meta={
                  <span className={result.receipt.status === "rejected" ? "text-destructive" : undefined}>
                    {t.receipt(result.receipt)}
                  </span>
                }
              >
                {removeButton(item)}
              </FileRow>
            );
          }
          return (
            <FileRow
              key={item.id}
              icon={<FileWarningIcon />}
              name={item.name}
              meta={<span className="text-destructive">{t.problems[result.problem]}</span>}
            >
              {removeButton(item)}
            </FileRow>
          );
        })}
      </FileList>
      {unique.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {unique.length > 1 && (
            <Button variant="outline" disabled={busy} onClick={downloadAllPdf}>
              <DownloadIcon />
              {t.allPdf}
            </Button>
          )}
          <Button variant="outline" disabled={busy} onClick={downloadExcel}>
            <FileSpreadsheetIcon />
            {t.excel}
          </Button>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {message}
          </p>
        </div>
      )}
      {selected && view && (
        <InvoiceDetails view={view} lang={lang} heading={heading} busy={busy} onPdf={() => downloadPdf(selected)} />
      )}
    </div>
  );
}
