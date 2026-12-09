import { cn } from "cn";
import { type ReactNode, type RefObject, useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import {
  ArrowLeftIcon,
  DownloadIcon,
  FileCheckIcon,
  FileSpreadsheetIcon,
  FileWarningIcon,
  LoaderCircleIcon,
  ReceiptTextIcon,
  ShareIcon,
  Trash2Icon,
  XIcon,
} from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { Tip } from "~/components/ui/tooltip";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName } from "~/lib/files";
import { keyed } from "~/lib/keys";
import { mapLimit } from "~/lib/limit";
import { useNumberLocale } from "~/lib/numbers";
import { afterPaint, paced } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { pdfBlob } from "~/lib/pdf-edit";
import { shareFiles, useCanShare } from "~/lib/share";
import { writeXlsx } from "~/lib/xlsx";
import { zipBlobs } from "~/lib/zip";
import { type BatchSummary, batchSummary, matchReceipts, otherParty, ownTaxId } from "./batch";
import { formatDateRange, formatMoment, money, vocabulary } from "./labels";
import { InvoiceTable, type ListEntry } from "./list";
import { type Entry, readSource, repeatedInvoices } from "./logic";
import type { Invoice, ReadProblem, ReadResult, Receipt, SatQuery } from "./model";
import { batchPdf, invoicePdf } from "./pdf";
import { askSat, type SatAnswer, type SatCheck, type SatFailure, satKey, satQueriesOf, satQueryOf, satReading } from "./sat";
import { SatConsent, SatResult } from "./sat-ui";
import { loadSbsTable, needsSbsRate, sbsRateOn, type SbsTable } from "./sbs";
import { invoiceSheets } from "./sheets";
import { readSources, type Source } from "./source";
import { documentName, documentTitle, type Field, fileStem, invoiceSummary, invoiceView, type InvoiceView } from "./view";

type Item = { id: string; name: string; container?: string; result?: ReadResult };

type InvoiceItem = Item & { result: { kind: "invoice"; invoice: Invoice } };

type Status = { ok: boolean; text: string };

type Job = { key: string; label: string; value?: number };

export type Texts = {
  summary: (count: string, total: number) => string;
  reading: string;
  readingCount: (done: string, total: string) => string;
  view: string;
  remove: string;
  duplicate: string;
  pdf: string;
  allPdf: string;
  building: (done: string, total: string) => string;
  excel: string;
  share: string;
  shareAgain: string;
  back: string;
  search: string;
  document: string;
  matches: (count: string, total: number) => string;
  noMatches: string;
  date: string;
  party: string;
  taxId: string;
  range: (from: string, to: string, total: string) => string;
  pages: string;
  page: (number: number) => string;
  previous: string;
  next: string;
  outcome: (status: Receipt["status"], authority: Receipt["authority"]) => string;
  noAnswer: (authority: Receipt["authority"]) => string;
  preparing: string;
  done: (name: string) => string;
  noRate: (name: string) => string;
  failed: string;
  problems: Record<ReadProblem, string>;
  receipt: (receipt: Receipt) => string;
  overview: string;
  repeatedNote: (count: number) => string;
  problemsNote: (count: number) => string;
  answersNote: (count: number, authority: Receipt["authority"]) => string;
  zipName: string;
  excelName: string;
  summaryName: string;
  reportFooter: string;
  sat: {
    check: string;
    title: (count: string, total: number) => string;
    sends: (total: number) => string;
    fields: Record<keyof SatQuery, string>;
    send: string;
    cancel: string;
    checking: string;
    progress: (done: string, total: string) => string;
    status: (state: string) => string;
    checkedAt: (when: string) => string;
    checked: (count: string, total: number) => string;
    unanswered: (count: string, total: number) => string;
    failures: Record<SatFailure, string>;
    noAnswer: string;
  };
};

function isInvoice(item: Item): item is InvoiceItem {
  return item.result?.kind === "invoice";
}

function pdfName(item: InvoiceItem) {
  return `${fileStem(item.result.invoice, baseName(item.name))}.pdf`;
}

async function printed(invoice: Invoice, lang: Lang, locale: string) {
  const pdf417 = invoice.country === "CL" && invoice.ids.ted ? await import("./pdf417").then((module) => module.pdf417, () => undefined) : undefined;
  return invoicePdf(invoice, lang, locale, { pdf417 });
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

function BatchTotals({ summary, lang, locale }: { summary: BatchSummary; lang: Lang; locale: string }) {
  const t = useMessages().tools["invoice-xml"].ui;
  const vocab = vocabulary[lang];
  const { groups } = summary;
  const countries = new Set(groups.map((group) => group.invoice.country)).size > 1;
  const currencies = new Set(groups.map((group) => group.invoice.currency)).size > 1;
  const amount = (value: number | undefined, currency: string) => (value === undefined ? "" : money(value, currency, locale));
  return (
    <section aria-label={t.overview} className="overflow-hidden rounded-xl border bg-card">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-[13px] text-muted-foreground">
            <th scope="col" className="py-2 pr-3 pl-4 font-medium">
              {vocab.columns.type}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {vocab.quantity}
            </th>
            <th scope="col" className="hidden px-3 py-2 text-right font-medium @xl/main:table-cell">
              {vocab.columns.subtotal}
            </th>
            <th scope="col" className="hidden px-3 py-2 text-right font-medium @xl/main:table-cell">
              {vocab.columns.taxes}
            </th>
            <th scope="col" className="py-2 pr-4 pl-3 text-right font-medium">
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
              <tr key={group.key} className="border-b last:border-0">
                <th scope="row" className="py-2 pr-3 pl-4 text-left font-normal">
                  {documentName(invoice, lang)}
                  {detail && <span className="ml-2 text-[13px] text-muted-foreground">{detail}</span>}
                </th>
                <td className="px-3 py-2 text-right tabular-nums">{group.count.toLocaleString(locale)}</td>
                <td className="hidden px-3 py-2 text-right whitespace-nowrap tabular-nums @xl/main:table-cell">
                  {amount(group.subtotal, invoice.currency)}
                </td>
                <td className="hidden px-3 py-2 text-right whitespace-nowrap tabular-nums @xl/main:table-cell">
                  {amount(group.taxes, invoice.currency)}
                </td>
                <td className="py-2 pr-4 pl-3 text-right font-medium whitespace-nowrap tabular-nums">
                  {amount(group.total, invoice.currency)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function InvoiceDetails({
  view,
  status,
  sat,
  lang,
  heading,
}: {
  view: InvoiceView;
  status?: Status;
  sat?: ReactNode;
  lang: Lang;
  heading: RefObject<HTMLHeadingElement | null>;
}) {
  const vocab = vocabulary[lang];
  const id = useId();
  return (
    <article aria-labelledby={id} className="rounded-xl border bg-card">
      <header className="border-b p-5 sm:p-6">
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
        {sat}
      </header>
      <div className="grid grid-cols-1 gap-8 p-5 sm:p-6">
        {view.facts.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            {keyed(view.facts, fieldName).map(({ key, item: field }) => (
              <div key={key} className="min-w-0">
                <dt className="text-sm text-muted-foreground">{field.label}</dt>
                <dd className="break-words">
                  {field.value}
                  {field.detail && <span className="block text-sm text-muted-foreground">{field.detail}</span>}
                </dd>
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

function Toolbar({ children, add, actions, message }: { children: ReactNode; add?: ReactNode; actions?: ReactNode; message: string | null }) {
  return (
    <div className="z-20 -mx-(--gutter) -mt-4 border-b md:sticky md:top-0 bg-[color-mix(in_oklch,var(--muted)_50%,var(--background))] px-(--gutter) py-2.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-1">{children}</div>
        {add}
        {actions && <div className="flex w-full flex-wrap gap-2 *:grow @xl/main:w-auto @xl/main:flex-nowrap @xl/main:items-center @xl/main:*:grow-0">{actions}</div>}
      </div>
      <p role="status" aria-live="polite" className={cn("mt-1.5 text-[13px] text-muted-foreground", !message && "sr-only")}>
        {message}
      </p>
    </div>
  );
}

function Heading({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="grid min-w-0 text-sm">
      <p className="truncate font-medium">{title}</p>
      {meta && <p className="truncate text-[13px] text-muted-foreground tabular-nums">{meta}</p>}
    </div>
  );
}

export default function InvoiceXml({ lang }: { lang: Lang }) {
  const t = useMessages().tools["invoice-xml"].ui;
  const locale = useNumberLocale(lang);
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [sbsTable, setSbsTable] = useState<SbsTable | "failed">();
  const [satChecks, setSatChecks] = useState<ReadonlyMap<string, SatCheck>>(new Map());
  const [satAsk, setSatAsk] = useState<{ scope: string; queries: SatQuery[] } | null>(null);
  const [satBusy, setSatBusy] = useState(false);
  const prepared = useRef<{ key: string; file: File } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const canShare = useCanShare("a.pdf", "application/pdf");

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
  const satOf = (invoice: Invoice) => {
    const query = satQueryOf(invoice);
    return query ? satChecks.get(satKey(query)) : undefined;
  };
  const entries = useMemo(
    () =>
      items.filter(isInvoice).map(
        (item): ListEntry => ({
          id: item.id,
          name: item.name,
          invoice: item.result.invoice,
          receipt: answers.byInvoice.get(item.id),
          sat: satOf(item.result.invoice),
          repeated: repeated.has(item.id),
        }),
      ),
    [items, answers, repeated, satChecks],
  );

  const invoices = items.filter(isInvoice);
  const chosen = invoices.find((item) => item.id === selectedId);
  const selected = batch ? chosen : (chosen ?? invoices[0]);
  const needsRate = selected !== undefined && needsSbsRate(selected.result.invoice);
  useEffect(() => {
    if (!needsRate || sbsTable) return;
    let active = true;
    void loadSbsTable().then((table) => {
      if (active) setSbsTable(table ?? "failed");
    });
    return () => {
      active = false;
    };
  }, [needsRate, sbsTable]);
  const view = useMemo(() => {
    if (!selected) return undefined;
    const invoice = selected.result.invoice;
    const sbs = !needsSbsRate(invoice)
      ? undefined
      : sbsTable === undefined
        ? "loading"
        : sbsTable === "failed"
          ? "failed"
          : sbsRateOn(sbsTable, invoice.issued);
    return invoiceView(invoice, lang, locale, { sbs });
  }, [selected, lang, locale, sbsTable]);
  const answer = selected ? answers.byInvoice.get(selected.id) : undefined;
  const status: Status | undefined = answer
    ? {
        ok: answer.status === "accepted" || answer.status === "observed",
        text: vocabulary[lang].answer(answer, formatMoment(answer.date, answer.time, locale)),
      }
    : view?.status;
  const listed = items.filter((item) => !answers.attached.has(item.id));
  const others = listed.filter((item) => !isInvoice(item));
  const reading = items.some((item) => !item.result);
  const loading = items.every((item) => !item.result);
  const readingText = progress ? t.readingCount(progress.done.toLocaleString(locale), progress.total.toLocaleString(locale)) : t.reading;
  const busy = job !== null;
  const attachedFrom = (authority: Receipt["authority"]) =>
    items.filter(
      (item) => answers.attached.has(item.id) && item.result?.kind === "receipt" && item.result.receipt.authority === authority,
    ).length;
  const sunatAnswers = attachedFrom("SUNAT");
  const dianAnswers = attachedFrom("DIAN");
  const problems = items.filter((item) => item.result?.kind === "problem").length;
  const satScope = selected?.id ?? "batch";
  const satQueries = selected ? satQueriesOf([selected.result.invoice]) : batch ? satQueriesOf(unique.map((item) => item.result.invoice)) : [];
  const asking = satAsk?.scope === satScope ? satAsk : null;
  const selectedSat = selected ? satOf(selected.result.invoice) : undefined;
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
    await afterPaint();
    const read = await mapLimit(files, 1, async (file): Promise<Source[] | null> => {
      try {
        return readSources(file.name, new Uint8Array(await file.arrayBuffer()));
      } catch {
        return null;
      }
    });
    const total = read.reduce((sum, sources) => sum + (sources?.length ?? 0), 0);
    const pause = paced();
    let done = 0;
    for (const [index, sources] of read.entries()) {
      const found: Entry[] = sources ? [] : [{ name: files[index].name, result: { kind: "problem", problem: "broken" } }];
      for (const source of sources ?? []) {
        found.push(...readSource(source));
        done += 1;
        setProgress({ done, total });
        await pause();
      }
      const added = found.map((entry) => ({ id: crypto.randomUUID(), ...entry }));
      const placeholder = placeholders[index].id;
      setItems((current) => current.flatMap((item) => (item.id === placeholder ? added : [item])));
    }
    setProgress(null);
  }

  function remove(id: string) {
    setMessage(null);
    prepared.current = null;
    if (selectedId === id) setSelectedId(null);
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

  async function run(key: string, make: (step: (value: number, label: string) => void) => Promise<{ blob: Blob; name: string; note?: string }>) {
    setJob({ key, label: t.preparing });
    setMessage(t.preparing);
    try {
      await afterPaint();
      const { blob, name, note } = await make((value, label) => setJob({ key, label, value }));
      saveBlob(blob, name);
      setMessage(note ?? t.done(name));
    } catch {
      setMessage(t.failed);
    } finally {
      setJob(null);
    }
  }

  async function share(key: string, title: string, make: () => Promise<{ blob: Blob; name: string }>) {
    setJob({ key: "share", label: t.preparing });
    try {
      let file = prepared.current?.key === key ? prepared.current.file : undefined;
      if (!file) {
        setMessage(t.preparing);
        await afterPaint();
        const { blob, name } = await make();
        file = new File([blob], name, { type: blob.type });
        prepared.current = { key, file };
      }
      const outcome = await shareFiles([file], title);
      setMessage(outcome === "blocked" ? t.shareAgain : null);
    } catch {
      setMessage(t.failed);
    } finally {
      setJob(null);
    }
  }

  function satMessage(results: (SatAnswer | SatFailure)[]) {
    const failures = results.filter((result): result is SatFailure => typeof result === "string");
    const answered = results.length - failures.length;
    if (results.length === 1) {
      const [only] = results;
      return typeof only === "string" ? t.sat.failures[only] : t.sat.status(satReading(only, vocabulary[lang]).text);
    }
    if (answered === 0) return t.sat.failures[failures.every((failure) => failure === "offline") ? "offline" : "unavailable"];
    return [
      t.sat.checked(answered.toLocaleString(locale), answered),
      failures.length > 0 ? t.sat.unanswered(failures.length.toLocaleString(locale), failures.length) : undefined,
    ]
      .filter(Boolean)
      .join(" ");
  }

  async function checkSat(queries: SatQuery[]) {
    setSatAsk(null);
    setSatBusy(true);
    setSatChecks((current) => new Map([...current, ...queries.map((query): [string, SatCheck] => [satKey(query), { kind: "checking" }])]));
    const total = queries.length.toLocaleString(locale);
    setMessage(queries.length === 1 ? t.sat.checking : t.sat.progress("0", total));
    const results: (SatAnswer | SatFailure)[] = [];
    try {
      await askSat(queries, (asked, answers) => {
        const at = new Date();
        results.push(...answers);
        setSatChecks((current) => {
          const next = new Map(current);
          asked.forEach((query, index) => {
            const answer = answers[index];
            next.set(satKey(query), typeof answer === "string" ? { kind: "failed", reason: answer } : { kind: "answered", answer, at });
          });
          return next;
        });
        if (queries.length > 1) setMessage(t.sat.progress(results.length.toLocaleString(locale), total));
      });
      setMessage(satMessage(results));
    } finally {
      setSatBusy(false);
    }
  }

  function makePdf(item: InvoiceItem) {
    return async () => ({ blob: pdfBlob(await printed(item.result.invoice, lang, locale)), name: pdfName(item) });
  }

  function pdfFiles() {
    return mapLimit(selected ? [selected] : unique, 1, async (item) => {
      const name = pdfName(item);
      return new File([pdfBlob(await printed(item.result.invoice, lang, locale))], name, { type: "application/pdf" });
    });
  }

  function downloadAllPdf() {
    return run("all", async (step) => {
      const total = unique.length.toLocaleString(locale);
      const pause = paced();
      const files: { name: string; blob: Blob }[] = [];
      for (const [index, item] of unique.entries()) {
        step(index / unique.length, t.building((index + 1).toLocaleString(locale), total));
        await pause();
        files.push({ name: pdfName(item), blob: pdfBlob(await printed(item.result.invoice, lang, locale)) });
      }
      step(1, t.building(total, total));
      return { blob: await zipBlobs(files), name: t.zipName };
    });
  }

  function downloadExcel() {
    return run("excel", async () => {
      const needed = unique.some((item) => needsSbsRate(item.result.invoice));
      const table = !needed ? null : typeof sbsTable === "object" ? sbsTable : await loadSbsTable();
      if (table) setSbsTable(table);
      const bytes = writeXlsx(
        invoiceSheets(
          unique.map((item) => {
            const invoice = item.result.invoice;
            const lookup = table && needsSbsRate(invoice) ? sbsRateOn(table, invoice.issued) : undefined;
            const checked = satOf(invoice);
            return {
              file: item.name,
              invoice,
              receipt: answers.byInvoice.get(item.id),
              sbs: typeof lookup === "object" ? lookup : undefined,
              sat: checked?.kind === "answered" ? checked.answer : undefined,
            };
          }),
          lang,
          locale,
        ),
      );
      return {
        blob: new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        name: t.excelName,
        note: needed && !table ? t.noRate(t.excelName) : undefined,
      };
    });
  }

  function shareSummary() {
    const count = t.summary(unique.length.toLocaleString(locale), unique.length);
    return share(`summary:${unique.map((item) => item.id).join(",")}`, count, async () => ({
      blob: pdfBlob(
        await batchPdf(
          entries.filter((entry) => !entry.repeated),
          own,
          lang,
          locale,
          { title: count, period: summary?.from && summary.to ? formatDateRange(summary.from, summary.to, locale) : undefined, texts: t },
        ),
      ),
      name: t.summaryName,
    }));
  }

  if (items.length === 0) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="xml" multiple onFiles={add} />
      </WorkspaceEmpty>
    );
  }

  const removeButton = (item: Item) => (
    <Tip label={t.remove}>
      <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={`${t.remove}: ${item.name}`} onClick={() => remove(item.id)}>
        <XIcon />
      </Button>
    </Tip>
  );

  const fileRow = (item: Item) => {
    const result = item.result;
    if (!result) {
      return (
        <FileRow key={item.id} icon={<ReceiptTextIcon />} name={item.name} meta={readingText}>
          {removeButton(item)}
        </FileRow>
      );
    }
    if (result.kind === "invoice") {
      const answered = answers.byInvoice.get(item.id);
      const line = [invoiceSummary(result.invoice, lang, locale), repeated.has(item.id) ? t.duplicate : undefined, answered ? vocabulary[lang].answer(answered) : undefined]
        .filter(Boolean)
        .join(" · ");
      return (
        <FileRow
          key={item.id}
          icon={<ReceiptTextIcon />}
          name={otherParty(result.invoice, own).name ?? result.invoice.seller.name ?? item.name}
          meta={answered?.status === "rejected" ? <span className="text-destructive">{line}</span> : line}
        >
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
          meta={<span className={result.receipt.status === "rejected" ? "text-destructive" : undefined}>{t.receipt(result.receipt)}</span>}
        >
          {removeButton(item)}
        </FileRow>
      );
    }
    return (
      <FileRow key={item.id} icon={<FileWarningIcon />} name={item.name} meta={<span className="text-destructive">{t.problems[result.problem]}</span>}>
        {removeButton(item)}
      </FileRow>
    );
  };

  const secondary: ReactNode[] = [];
  let main: ReactNode = null;
  const icon = (key: string, idle: ReactNode) => (job?.key === key ? <LoaderCircleIcon className="animate-spin" /> : idle);
  const satButton =
    satQueries.length > 0 ? (
      <Button
        key="sat"
        variant="outline"
        disabled={satBusy}
        aria-expanded={asking !== null}
        onClick={() => setSatAsk(asking ? null : { scope: satScope, queries: satQueries })}
      >
        <FileCheckIcon />
        {t.sat.check}
      </Button>
    ) : null;
  if (selected) {
    if (canShare) {
      secondary.push(
        <Button key="share" variant="outline" disabled={busy} onClick={() => share(`pdf:${selected.id}`, documentTitle(selected.result.invoice, lang), makePdf(selected))}>
          {icon("share", <ShareIcon />)}
          {t.share}
        </Button>,
      );
    }
    if (!batch) {
      secondary.push(
        <Button key="excel" variant="outline" disabled={busy} onClick={downloadExcel}>
          {icon("excel", <FileSpreadsheetIcon />)}
          {t.excel}
        </Button>,
      );
    }
    if (satButton) secondary.push(satButton);
    main = (
      <MainButton key="pdf" disabled={busy} className={cn("order-first @xl/main:order-none", secondary.length % 2 === 0 && "basis-full @xl/main:basis-auto")} onClick={() => run("pdf", makePdf(selected))}>
        {icon("pdf", <DownloadIcon />)}
        {t.pdf}
      </MainButton>
    );
  } else if (batch) {
    if (canShare) {
      secondary.push(
        <Button key="share" variant="outline" disabled={busy} onClick={shareSummary}>
          {icon("share", <ShareIcon />)}
          {t.share}
        </Button>,
      );
    }
    secondary.push(
      job?.key === "all" ? (
        <WorkingButton key="all" className="h-9 @xl/main:w-64" label={job.label} value={job.value} />
      ) : (
        <Button key="all" variant="outline" disabled={busy} onClick={downloadAllPdf}>
          <DownloadIcon />
          {t.allPdf}
        </Button>
      ),
    );
    if (satButton) secondary.push(satButton);
    main = (
      <MainButton key="excel" disabled={busy} className={cn("order-first @xl/main:order-none", secondary.length % 2 === 0 && "basis-full @xl/main:basis-auto")} onClick={downloadExcel}>
        {icon("excel", <FileSpreadsheetIcon />)}
        {t.excel}
      </MainButton>
    );
  }
  const actions = main ? [...secondary, main, <ContinueWith key="next" files={pdfFiles} />] : undefined;
  const period = summary?.from && summary.to ? formatDateRange(summary.from, summary.to, locale) : undefined;
  const count = t.summary(unique.length.toLocaleString(locale), unique.length);

  return (
    <Workspace className="@2xl/main:grid-cols-1 @5xl/main:grid-cols-1">
      <Canvas aria-label={selected?.name ?? (batch ? count : items[0]?.name)}>
        <Toolbar
          message={message}
          add={batch && selected ? undefined : <FileDrop lang={lang} kind="xml" multiple compact onFiles={add} />}
          actions={actions}
        >
          {batch && selected ? (
            <>
              <Button variant="ghost" className="-ml-2.5" onClick={() => setSelectedId(null)}>
                <ArrowLeftIcon />
                {t.back}
              </Button>
              <Button variant="ghost" className="-mr-2.5 ml-auto text-muted-foreground" onClick={() => remove(selected.id)}>
                <Trash2Icon />
                {t.remove}
              </Button>
            </>
          ) : batch ? (
            <Heading title={count} meta={reading ? t.reading : period} />
          ) : (
            <>
              <Heading title={listed[0]?.name ?? count} meta={reading ? t.reading : count} />
              {listed.length === 1 && removeButton(listed[0])}
            </>
          )}
        </Toolbar>
        {loading && (
          <Working
            className="flex-1 fill-mode-both [animation-delay:300ms]"
            title={readingText}
            value={progress ? progress.done / progress.total : null}
          />
        )}
        {asking && <SatConsent queries={asking.queries} locale={locale} onSend={() => checkSat(asking.queries)} onCancel={() => setSatAsk(null)} />}
        {selected && view ? (
          <InvoiceDetails
            view={view}
            status={status}
            sat={selectedSat && <SatResult check={selectedSat} lang={lang} locale={locale} />}
            lang={lang}
            heading={heading}
          />
        ) : (
          summary && <BatchTotals summary={summary} lang={lang} locale={locale} />
        )}
        {!selected && notes.length > 0 && (
          <ul className="grid gap-1 text-[13px] text-muted-foreground">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
        {batch && !selected && others.length > 0 && <FileList>{others.map(fileRow)}</FileList>}
        {batch && !selected && <InvoiceTable entries={entries} own={own} lang={lang} locale={locale} onOpen={show} onRemove={remove} />}
        {!batch && (listed.length > 1 || problems > 0) && <FileList>{listed.map(fileRow)}</FileList>}
      </Canvas>
    </Workspace>
  );
}
