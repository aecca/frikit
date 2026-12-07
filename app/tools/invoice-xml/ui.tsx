import { type ReactNode, type RefObject, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import {
  DownloadIcon,
  EyeIcon,
  FileCheckIcon,
  FileSpreadsheetIcon,
  FileWarningIcon,
  ReceiptTextIcon,
  TableIcon,
  XIcon,
} from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, zipFiles } from "~/lib/files";
import { keyed } from "~/lib/keys";
import { mapLimit } from "~/lib/limit";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob } from "~/lib/pdf-edit";
import { writeXlsx } from "~/lib/xlsx";
import { type BatchSummary, batchSummary, matchReceipts, otherParty, ownTaxId } from "./batch";
import { formatDateRange, formatMoment, money, vocabulary } from "./labels";
import { type Entry, readInvoiceFile, repeatedInvoices } from "./logic";
import type { Invoice, ReadProblem, ReadResult, Receipt } from "./model";
import { invoicePdf } from "./pdf";
import { invoiceSheets } from "./sheets";
import { documentName, documentTitle, type Field, fileStem, invoiceSummary, invoiceView, type InvoiceView } from "./view";

type Item = { id: string; name: string; container?: string; result?: ReadResult };

type InvoiceItem = Item & { result: { kind: "invoice"; invoice: Invoice } };

type Status = { ok: boolean; text: string };

export type Texts = {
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
  overview: string;
  showOverview: string;
  repeatedNote: (count: number) => string;
  problemsNote: (count: number) => string;
  answersNote: (count: number, authority: Receipt["authority"]) => string;
  zipName: string;
  excelName: string;
};

function isInvoice(item: Item): item is InvoiceItem {
  return item.result?.kind === "invoice";
}

function pdfName(item: InvoiceItem) {
  return `${fileStem(item.result.invoice, baseName(item.name))}.pdf`;
}

function fieldName(field: Field) {
  return `${field.label}: ${field.value}`;
}

function Fields({ fields }: { fields: Field[] }) {
  return (
    <dl className="grid grid-cols-1 gap-y-2.5 sm:grid-cols-[minmax(9rem,13rem)_minmax(0,1fr)] sm:gap-x-6">
      {keyed(fields, fieldName).map(({ key, item: field }) => (
        <div key={key} className="grid grid-cols-1 gap-0.5 sm:col-span-2 sm:grid-cols-subgrid">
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
            {keyed(party.fields, fieldName).map(({ key, item: field }) => (
              <div key={key} className="flex flex-wrap gap-x-2">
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
          {view.lines.map((line) => (
            <tr key={line.number} className="border-b align-top last:border-0">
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
        {view.lines.map((line) => (
          <li key={line.number} className="grid grid-cols-1 gap-1.5 py-3 first:pt-0">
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
          {keyed(main, (total) => total.label).map(({ key, item: row }) => (
            <div
              key={key}
              className={row.total ? "mt-1 flex justify-between gap-6 border-t pt-2.5 text-lg font-semibold" : "flex justify-between gap-6"}
            >
              <dt className={row.total ? undefined : "text-muted-foreground"}>{row.label}</dt>
              <dd className="text-right">{row.value}</dd>
            </div>
          ))}
        </dl>
        {after.length > 0 && (
          <dl className="grid grid-cols-1 gap-1 text-sm text-muted-foreground tabular-nums">
            {keyed(after, (total) => total.label).map(({ key, item: row }) => (
              <div key={key} className="flex justify-between gap-6">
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

function BatchOverview({
  summary,
  lang,
  locale,
  notes,
  busy,
  onExcel,
}: {
  summary: BatchSummary;
  lang: Lang;
  locale: string;
  notes: string[];
  busy: boolean;
  onExcel: () => void;
}) {
  const t = useMessages().tools["invoice-xml"].ui;
  const vocab = vocabulary[lang];
  const id = useId();
  const { groups } = summary;
  const countries = new Set(groups.map((group) => group.invoice.country)).size > 1;
  const currencies = new Set(groups.map((group) => group.invoice.currency)).size > 1;
  const amount = (value: number | undefined, currency: string) => (value === undefined ? "" : money(value, currency, locale));
  return (
    <section aria-labelledby={id} className="grid grid-cols-1 gap-3">
      <div className="overflow-hidden rounded-xl border bg-card">
        <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 border-b p-5 sm:p-6">
          <div className="min-w-0">
            <h2 id={id} className="text-xl font-semibold tracking-tight">
              {t.overview}
            </h2>
            {summary.from && summary.to && (
              <p className="mt-1 text-sm text-muted-foreground">{formatDateRange(summary.from, summary.to, locale)}</p>
            )}
          </div>
          <MainButton disabled={busy} onClick={onExcel}>
            <FileSpreadsheetIcon />
            {t.excel}
          </MainButton>
        </header>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th scope="col" className="py-2.5 pr-3 pl-5 font-medium">
                {vocab.columns.type}
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                {vocab.quantity}
              </th>
              <th scope="col" className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">
                {vocab.columns.subtotal}
              </th>
              <th scope="col" className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">
                {vocab.columns.taxes}
              </th>
              <th scope="col" className="py-2.5 pr-5 pl-3 text-right font-medium">
                {vocab.columns.total}
              </th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => {
              const { invoice } = group;
              const detail = [countries ? vocab.countries[invoice.country] : undefined, currencies ? invoice.currency : undefined]
                .filter(Boolean)
                .join(" · ");
              return (
                <tr key={group.key} className="border-b align-top last:border-0">
                  <th scope="row" className="py-3 pr-3 pl-5 text-left font-normal">
                    {documentName(invoice, lang)}
                    {detail && <span className="block text-[13px] text-muted-foreground">{detail}</span>}
                  </th>
                  <td className="px-3 py-3 text-right tabular-nums">{group.count.toLocaleString(locale)}</td>
                  <td className="hidden px-3 py-3 text-right whitespace-nowrap tabular-nums sm:table-cell">
                    {amount(group.subtotal, invoice.currency)}
                  </td>
                  <td className="hidden px-3 py-3 text-right whitespace-nowrap tabular-nums sm:table-cell">
                    {amount(group.taxes, invoice.currency)}
                  </td>
                  <td className="py-3 pr-5 pl-3 text-right font-medium whitespace-nowrap tabular-nums">
                    {amount(group.total, invoice.currency)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {notes.length > 0 && (
        <ul className="grid gap-1 text-[13px] text-muted-foreground">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function InvoiceDetails({
  view,
  status,
  lang,
  heading,
  busy,
  onPdf,
}: {
  view: InvoiceView;
  status?: Status;
  lang: Lang;
  heading: RefObject<HTMLHeadingElement | null>;
  busy: boolean;
  onPdf: () => void;
}) {
  const t = useMessages().tools["invoice-xml"].ui;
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
          {status && (
            <p className="mt-3 flex items-center gap-2 text-sm">
              <span aria-hidden="true">
                <StatusMark ok={status.ok} label={status.text} />
              </span>
              {status.text}
            </p>
          )}
          {view.warning && <p className="mt-3 text-sm text-destructive">{view.warning}</p>}
        </div>
        <MainButton disabled={busy} onClick={onPdf}>
          <DownloadIcon />
          {t.pdf}
        </MainButton>
      </header>
      <div className="grid grid-cols-1 gap-8 p-5 sm:p-6">
        {view.facts.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            {keyed(view.facts, fieldName).map(({ key, item: field }) => (
              <div key={key} className="min-w-0">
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
              {keyed(view.payments, (payment) => payment.title).map(({ key, item: payment }) => (
                <div key={key} className="grid grid-cols-1 gap-3">
                  <h4 className="font-medium">{payment.title}</h4>
                  <Fields fields={payment.fields} />
                  {keyed(payment.documents, (document) => document.title).map(({ key: documentKey, item: document }) => (
                    <div key={documentKey} className="grid grid-cols-1 gap-3 pt-2">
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
              {keyed(view.notes, (note) => note).map(({ key, item: note }) => (
                <p key={key} className="break-words whitespace-pre-line">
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
  const t = useMessages().tools["invoice-xml"].ui;
  const locale = useNumberLocale(lang);
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const { unique, repeated } = useMemo(() => {
    const all = items.filter(isInvoice);
    const repeatedIds = repeatedInvoices(all.map((item) => ({ id: item.id, invoice: item.result.invoice })));
    return { unique: all.filter((item) => !repeatedIds.has(item.id)), repeated: repeatedIds };
  }, [items]);

  const answers = useMemo(
    () =>
      matchReceipts(
        unique.map((item) => ({ id: item.id, invoice: item.result.invoice })),
        items.flatMap((item) => (item.result?.kind === "receipt" ? [{ id: item.id, receipt: item.result.receipt }] : [])),
      ),
    [items, unique],
  );
  const batch = unique.length > 1;
  const summary = useMemo(() => (batch ? batchSummary(unique.map((item) => item.result.invoice)) : undefined), [batch, unique]);
  const own = useMemo(() => ownTaxId(unique.map((item) => item.result.invoice)), [unique]);

  const invoices = items.filter(isInvoice);
  const chosen = invoices.find((item) => item.id === selectedId);
  const selected = batch ? chosen : (chosen ?? invoices[0]);
  const view = useMemo(
    () => (selected ? invoiceView(selected.result.invoice, lang, locale) : undefined),
    [selected, lang, locale],
  );
  const answer = selected ? answers.byInvoice.get(selected.id) : undefined;
  const status: Status | undefined = answer
    ? {
        ok: answer.status === "accepted" || answer.status === "observed",
        text: vocabulary[lang].answer(answer, formatMoment(answer.date, answer.time, locale)),
      }
    : view?.status;
  const listed = items.filter((item) => !answers.attached.has(item.id));
  const reading = items.some((item) => !item.result);
  const attachedFrom = (authority: Receipt["authority"]) =>
    items.filter(
      (item) => answers.attached.has(item.id) && item.result?.kind === "receipt" && item.result.receipt.authority === authority,
    ).length;
  const sunatAnswers = attachedFrom("SUNAT");
  const dianAnswers = attachedFrom("DIAN");
  const problems = items.filter((item) => item.result?.kind === "problem").length;
  const notes = [
    repeated.size > 0 ? t.repeatedNote(repeated.size) : undefined,
    sunatAnswers > 0 ? t.answersNote(sunatAnswers, "SUNAT") : undefined,
    dianAnswers > 0 ? t.answersNote(dianAnswers, "DIAN") : undefined,
    problems > 0 ? t.problemsNote(problems) : undefined,
  ].filter((note): note is string => Boolean(note));

  async function add(files: File[]) {
    setMessage(null);
    const placeholders = files.map((file) => ({ id: crypto.randomUUID(), name: file.name }));
    setItems((current) => [...current, ...placeholders]);
    await mapLimit(files, 1, async (file, index) => {
      let entries: Entry[];
      try {
        entries = readInvoiceFile(file.name, new Uint8Array(await file.arrayBuffer()));
      } catch {
        entries = [{ name: file.name, result: { kind: "problem", problem: "broken" } }];
      }
      const added = entries.map((entry) => ({ id: crypto.randomUUID(), ...entry }));
      const placeholder = placeholders[index].id;
      setItems((current) => current.flatMap((item) => (item.id === placeholder ? added : [item])));
    });
  }

  function remove(id: string) {
    setMessage(null);
    setItems((current) => current.filter((item) => item.id !== id));
  }

  function show(id: string) {
    if (batch && selectedId === id) {
      setSelectedId(null);
      return;
    }
    flushSync(() => setSelectedId(id));
    heading.current?.focus();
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
      const entries = await mapLimit(unique, 1, async (item) => ({
        name: pdfName(item),
        data: await invoicePdf(item.result.invoice, lang, locale),
      }));
      return { blob: zipFiles(entries), name: t.zipName };
    });
  }

  function downloadExcel() {
    return run(async () => {
      const bytes = writeXlsx(
        invoiceSheets(
          unique.map((item) => ({ file: item.name, invoice: item.result.invoice, receipt: answers.byInvoice.get(item.id) })),
          lang,
          locale,
        ),
      );
      return {
        blob: new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        name: t.excelName,
      };
    });
  }

  if (items.length === 0) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="xml" multiple onFiles={add} />
      </WorkspaceEmpty>
    );
  }

  const removeButton = (item: Item) => (
    <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${item.name}`} onClick={() => remove(item.id)}>
      <XIcon />
    </Button>
  );

  return (
    <Workspace>
      <Canvas aria-label={selected?.name ?? items[0]?.name}>
        <CanvasBar
          title={selected && view ? view.title : summary ? t.summary(unique.length.toLocaleString(locale), unique.length) : items[0]?.name}
          meta={
            reading && unique.length === 0
              ? t.reading
              : summary && !selected
                ? undefined
                : t.summary(unique.length.toLocaleString(locale), unique.length)
          }
        >
          {batch && selected && (
            <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)}>
              <TableIcon />
              {t.showOverview}
            </Button>
          )}
          <FileDrop lang={lang} kind="xml" multiple compact onFiles={add} />
        </CanvasBar>
        {selected && view ? (
          <InvoiceDetails view={view} status={status} lang={lang} heading={heading} busy={busy} onPdf={() => downloadPdf(selected)} />
        ) : summary ? (
          <BatchOverview summary={summary} lang={lang} locale={locale} notes={notes} busy={busy} onExcel={downloadExcel} />
        ) : null}
        {(listed.length > 1 || !selected) && (
          <FileList>
            {listed.map((item) => {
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
                const answered = answers.byInvoice.get(item.id);
                const line = [
                  invoiceSummary(invoice, lang, locale),
                  repeated.has(item.id) ? t.duplicate : undefined,
                  answered ? vocabulary[lang].answer(answered) : undefined,
                ]
                  .filter(Boolean)
                  .join(" · ");
                const isSelected = selected?.id === item.id;
                return (
                  <FileRow
                    key={item.id}
                    icon={<ReceiptTextIcon />}
                    name={otherParty(invoice, own).name ?? invoice.seller.name ?? item.name}
                    meta={answered?.status === "rejected" ? <span className="text-destructive">{line}</span> : line}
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
        )}
      </Canvas>
      <Panel aria-label={selected ? t.pdf : t.excel}>
        {listed.length === 1 && (
          <PanelGroup label={listed[0].name}>
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{t.summary(unique.length.toLocaleString(locale), unique.length)}</span>
              {removeButton(listed[0])}
            </div>
          </PanelGroup>
        )}
        <PanelResult className={listed.length > 1 ? "border-t-0 pt-0" : undefined}>
          {message && (
            <p aria-live="polite" className="text-xs text-muted-foreground">
              {message}
            </p>
          )}
          {selected ? (
            <MainButton size="lg" className="w-full" disabled={busy} onClick={() => downloadPdf(selected)}>
              <DownloadIcon />
              {t.pdf}
            </MainButton>
          ) : (
            batch && (
              <MainButton size="lg" className="w-full" disabled={busy} onClick={downloadExcel}>
                <FileSpreadsheetIcon />
                {t.excel}
              </MainButton>
            )
          )}
          {unique.length > 1 && (
            <Button variant="outline" size="sm" className="w-full" disabled={busy} onClick={downloadAllPdf}>
              <DownloadIcon />
              {t.allPdf}
            </Button>
          )}
          {unique.length > 0 && (selected || !batch) && (
            <Button variant="outline" size="sm" className="w-full" disabled={busy} onClick={downloadExcel}>
              <FileSpreadsheetIcon />
              {t.excel}
            </Button>
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
