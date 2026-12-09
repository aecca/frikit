import { cn } from "cn";
import { useMemo, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, SearchIcon, XIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Tip } from "~/components/ui/tooltip";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { type ListShape, listShape, otherParty } from "./batch";
import { formatDate, money, vocabulary } from "./labels";
import type { Invoice, Receipt } from "./model";
import type { SatCheck } from "./sat";
import { SatOutcome } from "./sat-ui";
import { documentTitle, documentTotal } from "./view";

export type ListEntry = { id: string; name: string; invoice: Invoice; receipt?: Receipt; sat?: SatCheck; repeated: boolean };

type Row = {
  entry: ListEntry;
  title: string;
  date: string;
  party: string;
  taxId: string;
  total: string;
  search: string;
};

const pageSize = 50;

function fold(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function pageList(count: number, current: number): (number | null)[] {
  if (count <= 7) return Array.from({ length: count }, (_, index) => index);
  const near = [current - 1, current, current + 1].filter((page) => page > 0 && page < count - 1);
  const pages = [0, ...near, count - 1];
  return pages.flatMap((page, index) => (index > 0 && page - pages[index - 1] > 1 ? [null, page] : [page]));
}

function Outcome({ receipt, shape }: { receipt?: Receipt; shape: ListShape }) {
  const t = useMessages().tools["invoice-xml"].ui;
  if (!receipt) return <span className="text-muted-foreground">{t.noAnswer(shape.authority ?? "SUNAT")}</span>;
  const ok = receipt.status === "accepted" || receipt.status === "observed";
  return (
    <span className={cn("inline-flex items-center gap-1.5", receipt.status === "rejected" && "text-destructive")}>
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", ok ? "bg-success" : receipt.status === "rejected" ? "bg-destructive" : "bg-muted-foreground")} />
      {t.outcome(receipt.status, receipt.authority)}
    </span>
  );
}

function Pager({
  page,
  pages,
  total,
  locale,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  locale: string;
  onPage: (page: number) => void;
}) {
  const t = useMessages().tools["invoice-xml"].ui;
  const from = page * pageSize + 1;
  const to = Math.min(total, (page + 1) * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-[13px] text-muted-foreground tabular-nums">
      <span>{t.range(from.toLocaleString(locale), to.toLocaleString(locale), total.toLocaleString(locale))}</span>
      <nav aria-label={t.pages} className="flex items-center gap-0.5">
        <Tip label={t.previous}>
          <Button variant="ghost" size="icon-sm" aria-label={t.previous} disabled={page === 0} onClick={() => onPage(page - 1)}>
            <ChevronLeftIcon />
          </Button>
        </Tip>
        {pageList(pages, page).map((item, index) =>
          item === null ? (
            <span key={`gap-${index}`} aria-hidden className="w-6 text-center">
              …
            </span>
          ) : (
            <Button
              key={item}
              variant={item === page ? "secondary" : "ghost"}
              size="icon-sm"
              aria-label={t.page(item + 1)}
              aria-current={item === page ? "page" : undefined}
              onClick={() => onPage(item)}
              className="text-[13px]"
            >
              {item + 1}
            </Button>
          ),
        )}
        <Tip label={t.next}>
          <Button variant="ghost" size="icon-sm" aria-label={t.next} disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>
            <ChevronRightIcon />
          </Button>
        </Tip>
      </nav>
    </div>
  );
}

export function InvoiceTable({
  entries,
  own,
  lang,
  locale,
  onOpen,
  onRemove,
}: {
  entries: ListEntry[];
  own: string | undefined;
  lang: Lang;
  locale: string;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const t = useMessages().tools["invoice-xml"].ui;
  const vocab = vocabulary[lang];
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const shape = useMemo(() => listShape(entries, own), [entries, own]);

  const rows = useMemo(
    () =>
      entries.map((entry): Row => {
        const { invoice } = entry;
        const party = otherParty(invoice, own);
        const taxId = party.taxId ? (shape.scheme ? party.taxId.value : [party.taxId.scheme, party.taxId.value].filter(Boolean).join(" ")) : "";
        const total = documentTotal(invoice);
        const title = documentTitle(invoice, lang);
        return {
          entry,
          title,
          date: invoice.issued ? formatDate(invoice.issued, locale, "medium") : "",
          party: party.name ?? entry.name,
          taxId,
          total: total === undefined ? "" : money(total, invoice.currency, locale),
          search: fold([title, party.name, party.taxId?.value, entry.name].filter(Boolean).join(" ")),
        };
      }),
    [entries, own, lang, locale, shape.scheme],
  );

  const words = fold(query).split(/\s+/).filter(Boolean);
  const matches = words.length === 0 ? rows : rows.filter((row) => words.every((word) => row.search.includes(word)));
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const current = Math.min(page, pages - 1);
  const shown = matches.slice(current * pageSize, (current + 1) * pageSize);
  const partyLabel = shape.side === "buyer" ? vocab.columns.buyer : shape.side === "seller" ? vocab.columns.seller : t.party;
  const statusLabel = shape.authority ?? vocab.columns.status;
  const satColumn = entries.some((entry) => entry.sat);

  function turn(next: number) {
    setPage(next);
    top.current?.scrollIntoView({ block: "start" });
  }

  const remove = (row: Row, className?: string) => (
    <Tip label={t.remove}>
      <Button
        variant="ghost"
        size="icon-sm"
        className={cn("text-muted-foreground", className)}
        aria-label={`${t.remove}: ${row.title}`}
        onClick={() => onRemove(row.entry.id)}
      >
        <XIcon />
      </Button>
    </Tip>
  );

  return (
    <div ref={top} className="scroll-mt-20 overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center gap-3 border-b px-3 py-2">
        <div className="relative min-w-0 flex-1 @2xl/main:max-w-xs">
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
            placeholder={t.search}
            aria-label={t.search}
            className="h-9 rounded-md bg-background pl-8 md:h-8 md:text-[13px]"
          />
        </div>
        {words.length > 0 && (
          <p role="status" className="text-[13px] whitespace-nowrap text-muted-foreground tabular-nums">
            {t.matches(matches.length.toLocaleString(locale), matches.length)}
          </p>
        )}
      </div>
      {shown.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">{t.noMatches}</p>
      ) : (
        <>
          <table className="hidden w-full text-sm @2xl/main:table">
            <thead>
              <tr className="border-b text-left text-[13px] text-muted-foreground">
                <th scope="col" className="py-2 pr-3 pl-4 font-medium">
                  {t.document}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t.date}
                </th>
                <th scope="col" className="w-full px-3 py-2 font-medium">
                  {partyLabel}
                </th>
                <th scope="col" className="hidden px-3 py-2 font-medium @4xl/main:table-cell">
                  {shape.scheme ?? t.taxId}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {vocab.columns.total}
                </th>
                {shape.answers && (
                  <th scope="col" className="px-3 py-2 font-medium">
                    {statusLabel}
                  </th>
                )}
                {satColumn && (
                  <th scope="col" className="px-3 py-2 font-medium">
                    {vocab.authorities.MX}
                  </th>
                )}
                <th scope="col" className="w-10 py-2 pr-2">
                  <span className="sr-only">{t.remove}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.entry.id} className="group border-b last:border-0 hover:bg-muted/40" onClick={() => onOpen(row.entry.id)}>
                  <td className="py-1.5 pr-3 pl-4 whitespace-nowrap">
                    <button
                      type="button"
                      className="rounded-sm font-medium outline-offset-2 group-hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpen(row.entry.id);
                      }}
                    >
                      {row.title}
                    </button>
                    {row.entry.repeated && <span className="ml-2 text-[13px] text-muted-foreground">{t.duplicate}</span>}
                  </td>
                  <td className="px-3 py-1.5 whitespace-nowrap text-muted-foreground">{row.date}</td>
                  <td className="max-w-0 truncate px-3 py-1.5">{row.party}</td>
                  <td className="hidden px-3 py-1.5 whitespace-nowrap text-muted-foreground tabular-nums @4xl/main:table-cell">{row.taxId}</td>
                  <td className="px-3 py-1.5 text-right font-medium whitespace-nowrap tabular-nums">{row.total}</td>
                  {shape.answers && (
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <Outcome receipt={row.entry.receipt} shape={shape} />
                    </td>
                  )}
                  {satColumn && <td className="px-3 py-1.5 whitespace-nowrap">{row.entry.sat && <SatOutcome check={row.entry.sat} lang={lang} />}</td>}
                  <td className="py-1 pr-2 text-right" onClick={(event) => event.stopPropagation()}>
                    {remove(row, "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="divide-y @2xl/main:hidden">
            {shown.map((row) => (
              <li key={row.entry.id} className="flex items-center">
                <button type="button" onClick={() => onOpen(row.entry.id)} className="flex min-w-0 flex-1 items-start gap-3 px-3 py-2.5 text-left">
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate text-[15px] font-medium">{row.party}</span>
                    <span className="truncate text-[13px] text-muted-foreground">
                      {[row.title, row.date, row.entry.repeated ? t.duplicate : undefined].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="grid shrink-0 justify-items-end">
                    <span className="text-[15px] font-medium tabular-nums">{row.total}</span>
                    {shape.answers && (
                      <span className="text-[13px]">
                        <Outcome receipt={row.entry.receipt} shape={shape} />
                      </span>
                    )}
                    {row.entry.sat && (
                      <span className="text-[13px]">
                        <SatOutcome check={row.entry.sat} lang={lang} />
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {pages > 1 && <Pager page={current} pages={pages} total={matches.length} locale={locale} onPage={turn} />}
    </div>
  );
}
