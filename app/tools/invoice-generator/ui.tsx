import { useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { DownloadIcon, ImagePlusIcon, PlusIcon, Trash2Icon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { pdfBlob } from "~/lib/pdf-edit";
import {
  buildInvoicePdf,
  computeTotals,
  currencies,
  type CurrencyCode,
  type DocumentKind,
  documentKinds,
  formatMoney,
  type InvoiceData,
  lineTotal,
} from "./logic";

type Item = InvoiceData["items"][number];
type Patch = (next: Partial<InvoiceData>) => void;
type Invoice = ReturnType<typeof useInvoice>;

function todayIso(offsetDays = 0) {
  const date = new Date(Date.now() + offsetDays * 86400000);
  return date.toISOString().slice(0, 10);
}

function defaultCurrency(lang: Lang): CurrencyCode {
  if (lang === "pt") return "BRL";
  if (lang === "en") return "USD";
  return "PEN";
}

function defaultTax(lang: Lang) {
  if (lang === "en") return 0;
  if (lang === "pt") return 0;
  return 18;
}

function useInvoice(lang: Lang) {
  const t = useMessages().tools["invoice-generator"].ui;
  const locale = useNumberLocale(lang);

  const [data, setData] = useState<InvoiceData>(() => ({
    kind: "quote",
    number: t.defaultNumber,
    issueDate: todayIso(0),
    dueDate: todayIso(15),
    currency: defaultCurrency(lang),
    taxRate: defaultTax(lang),
    issuerName: t.sampleIssuer,
    issuerTaxId: "",
    issuerContact: "",
    clientName: t.sampleClient,
    clientTaxId: "",
    clientContact: "",
    notes: t.sampleNotes,
    accentColor: "#1f2937",
    items: [
      { id: "row-1", description: t.sampleItem1, quantity: 1, unitPrice: 450 },
      { id: "row-2", description: t.sampleItem2, quantity: 2, unitPrice: 120 },
    ],
  }));

  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [lastPdf, setLastPdf] = useState<File | null>(null);

  function patch(next: Partial<InvoiceData>) {
    setData((current) => ({ ...current, ...next }));
    setLastPdf(null);
  }

  function updateItem(rowId: string, changes: Partial<Item>) {
    setData((current) => ({
      ...current,
      items: current.items.map((item) => (item.id === rowId ? { ...item, ...changes } : item)),
    }));
    setLastPdf(null);
  }

  function addItem() {
    setData((current) => ({
      ...current,
      items: [...current.items, { id: crypto.randomUUID(), description: "", quantity: 1, unitPrice: 0 }],
    }));
    setLastPdf(null);
  }

  function removeItem(rowId: string) {
    setData((current) => ({
      ...current,
      items: current.items.length > 1 ? current.items.filter((item) => item.id !== rowId) : current.items,
    }));
    setLastPdf(null);
  }

  async function pickLogo(file: File | undefined) {
    if (!file) return;
    if (file.type === "image/png" || file.type === "image/jpeg") {
      setLogoFile(file);
      setLastPdf(null);
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(bitmap, 0, 0);
      bitmap.close();
      const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (png) {
        setLogoFile(new File([png], "logo.png", { type: "image/png" }));
        setLastPdf(null);
      }
    } catch {
      return;
    }
  }

  async function exportPdf() {
    setBusy(true);
    try {
      const logo = logoFile
        ? { bytes: new Uint8Array(await logoFile.arrayBuffer()), mime: logoFile.type || "image/png" }
        : null;
      const bytes = await buildInvoicePdf(
        data,
        {
          kindTitle: t.kinds[data.kind],
          from: t.from,
          to: t.to,
          issueDate: t.issueDate,
          dueDate: t.dueDate,
          description: t.description,
          qty: t.qty,
          unitPrice: t.unitPrice,
          amount: t.amount,
          subtotal: t.subtotal,
          tax: t.tax,
          total: t.total,
          notes: t.notes,
          locale,
        },
        logo,
      );
      const safeNum = (data.number.trim() || data.kind).replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase();
      const fileName = `${safeNum}.pdf`;
      const file = new File([pdfBlob(bytes)], fileName, { type: "application/pdf" });
      saveBlob(file, fileName);
      setLastPdf(file);
    } finally {
      setBusy(false);
    }
  }

  return {
    data,
    logoFile,
    busy,
    lastPdf,
    patch,
    updateItem,
    addItem,
    removeItem,
    pickLogo,
    removeLogo: () => setLogoFile(null),
    exportPdf,
  };
}

export default function InvoiceGenerator({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["invoice-generator"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const invoice = useInvoice(lang);
  const { data, lastPdf } = invoice;
  const logoUrl = useObjectUrl(invoice.logoFile);
  const totals = computeTotals(data.items, data.taxRate);

  return (
    <Workspace>
      <Canvas aria-label={t.preview}>
        <CanvasBar title={`${t.kinds[data.kind]} ${data.number}`.trim()} meta={formatMoney(totals.total, data.currency, locale)} />
        <div className="mx-auto w-full max-w-[44rem] overflow-hidden rounded-xl border bg-white text-zinc-900 shadow-sm">
          <div className="h-2 w-full" style={{ backgroundColor: data.accentColor }} />
          <div className="grid gap-6 p-6 sm:p-8">
            <PreviewHeader data={data} logoUrl={logoUrl} />
            <PreviewParties data={data} />
            <PreviewLines lang={lang} data={data} />
            <PreviewTotals lang={lang} data={data} />
            {data.notes.trim() && (
              <div className="border-t border-zinc-200 pt-4 text-xs text-zinc-500">
                <p className="mb-1 font-semibold tracking-wider text-zinc-400 uppercase">{t.notes}</p>
                <p className="whitespace-pre-line">{data.notes}</p>
              </div>
            )}
          </div>
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <DocumentGroup invoice={invoice} />
        <PartyGroups data={data} onPatch={invoice.patch} />
        <ItemsGroup items={data.items} onUpdate={invoice.updateItem} onAdd={invoice.addItem} onRemove={invoice.removeItem} />
        <TaxGroup data={data} onPatch={invoice.patch} />

        <PanelResult>
          <p className="text-sm font-medium tabular-nums">
            {t.total}: {formatMoney(totals.total, data.currency, locale)}
          </p>
          <MainButton size="lg" className="w-full" disabled={invoice.busy} onClick={invoice.exportPdf}>
            <DownloadIcon />
            {t.downloadPdf}
          </MainButton>
          {lastPdf && <ContinueWith className="w-full justify-center" files={() => [lastPdf]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function PreviewHeader({ data, logoUrl }: { data: InvoiceData; logoUrl: string | null }) {
  const t = useMessages().tools["invoice-generator"].ui;

  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5">
      <div className="flex items-start gap-3.5">
        {logoUrl && <img src={logoUrl} alt="" className="max-h-12 max-w-28 object-contain" />}
        <div className="grid gap-0.5">
          <p className="text-base font-bold text-zinc-900">{data.issuerName.trim() || t.from}</p>
          {data.issuerTaxId.trim() && <p className="text-xs text-zinc-500">{data.issuerTaxId}</p>}
          {data.issuerContact.trim() && <p className="text-xs text-zinc-500 whitespace-pre-line">{data.issuerContact}</p>}
        </div>
      </div>
      <div className="text-right">
        <p className="text-xl font-bold tracking-tight uppercase" style={{ color: data.accentColor }}>
          {t.kinds[data.kind]}
        </p>
        {data.number.trim() && <p className="font-mono text-xs text-zinc-500">{data.number}</p>}
      </div>
    </div>
  );
}

function PreviewParties({ data }: { data: InvoiceData }) {
  const t = useMessages().tools["invoice-generator"].ui;

  return (
    <div className="flex flex-wrap items-start justify-between gap-4 text-xs">
      <div className="grid gap-0.5">
        <p className="font-semibold tracking-wider text-zinc-400 uppercase">{t.to}</p>
        <p className="text-sm font-semibold text-zinc-900">{data.clientName.trim() || "—"}</p>
        {data.clientTaxId.trim() && <p className="text-zinc-500">{data.clientTaxId}</p>}
        {data.clientContact.trim() && <p className="text-zinc-500 whitespace-pre-line">{data.clientContact}</p>}
      </div>
      <div className="grid gap-1 text-right tabular-nums">
        {data.issueDate && (
          <p>
            <span className="text-zinc-400">{t.issueDate}: </span>
            <span className="font-medium text-zinc-800">{data.issueDate}</span>
          </p>
        )}
        {data.dueDate && (
          <p>
            <span className="text-zinc-400">{t.dueDate}: </span>
            <span className="font-medium text-zinc-800">{data.dueDate}</span>
          </p>
        )}
      </div>
    </div>
  );
}

function PreviewLines({ lang, data }: { lang: Lang; data: InvoiceData }) {
  const t = useMessages().tools["invoice-generator"].ui;
  const locale = useNumberLocale(lang);

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-zinc-100 text-xs text-zinc-500">
            <th className="rounded-l-md px-3 py-2 text-left font-semibold">{t.description}</th>
            <th className="px-2 py-2 text-right font-semibold">{t.qty}</th>
            <th className="px-2 py-2 text-right font-semibold">{t.unitPrice}</th>
            <th className="rounded-r-md px-3 py-2 text-right font-semibold">{t.amount}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-200 tabular-nums">
          {data.items.map((item) => (
            <tr key={item.id}>
              <td className="px-3 py-2.5 text-zinc-800">{item.description.trim() || "—"}</td>
              <td className="px-2 py-2.5 text-right text-zinc-600">{item.quantity}</td>
              <td className="px-2 py-2.5 text-right text-zinc-600">{formatMoney(item.unitPrice, data.currency, locale)}</td>
              <td className="px-3 py-2.5 text-right font-medium text-zinc-900">
                {formatMoney(lineTotal(item), data.currency, locale)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PreviewTotals({ lang, data }: { lang: Lang; data: InvoiceData }) {
  const t = useMessages().tools["invoice-generator"].ui;
  const locale = useNumberLocale(lang);
  const totals = computeTotals(data.items, data.taxRate);

  return (
    <div className="flex justify-end">
      <div className="grid w-full max-w-64 gap-1.5 text-sm tabular-nums">
        <div className="flex justify-between text-zinc-500">
          <span>{t.subtotal}</span>
          <span className="text-zinc-800">{formatMoney(totals.subtotal, data.currency, locale)}</span>
        </div>
        {data.taxRate > 0 && (
          <div className="flex justify-between text-zinc-500">
            <span>
              {t.tax} ({data.taxRate}%)
            </span>
            <span className="text-zinc-800">{formatMoney(totals.tax, data.currency, locale)}</span>
          </div>
        )}
        <div className="mt-1 flex justify-between rounded-lg bg-zinc-100 px-3 py-2 text-base font-bold">
          <span className="text-zinc-900">{t.total}</span>
          <span style={{ color: data.accentColor }}>{formatMoney(totals.total, data.currency, locale)}</span>
        </div>
      </div>
    </div>
  );
}

function DocumentGroup({ invoice }: { invoice: Invoice }) {
  const t = useMessages().tools["invoice-generator"].ui;
  const id = useId();
  const logoInput = useRef<HTMLInputElement>(null);
  const { data, patch, logoFile } = invoice;

  return (
    <PanelGroup label={t.documentType} labelId={`${id}-kind`}>
      <SegmentedControl
        aria-labelledby={`${id}-kind`}
        value={data.kind}
        onValueChange={(kind: DocumentKind) => patch({ kind })}
        options={documentKinds.map((value) => ({ value, label: t.kinds[value] }))}
      />
      <div className="grid grid-cols-2 gap-2 pt-1">
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={`${id}-num`} className="text-xs text-muted-foreground">
            {t.number}
          </Label>
          <Input id={`${id}-num`} value={data.number} onChange={(e) => patch({ number: e.target.value })} className="h-9 min-w-0" />
        </div>
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={`${id}-cur`} className="text-xs text-muted-foreground">
            {t.currency}
          </Label>
          <Select value={data.currency} onValueChange={(next) => next && patch({ currency: next as CurrencyCode })}>
            <SelectTrigger id={`${id}-cur`} className="h-9 w-full min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {currencies.map((item) => (
                <SelectItem key={item.code} value={item.code} label={item.label}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={`${id}-issue`} className="text-xs text-muted-foreground">
            {t.issueDate}
          </Label>
          <Input id={`${id}-issue`} type="date" value={data.issueDate} onChange={(e) => patch({ issueDate: e.target.value })} className="h-9 min-w-0 px-2 text-xs tabular-nums" />
        </div>
        <div className="grid min-w-0 gap-1">
          <Label htmlFor={`${id}-due`} className="text-xs text-muted-foreground">
            {t.dueDate}
          </Label>
          <Input id={`${id}-due`} type="date" value={data.dueDate} onChange={(e) => patch({ dueDate: e.target.value })} className="h-9 min-w-0 px-2 text-xs tabular-nums" />
        </div>
      </div>
      <div className="flex items-center gap-2 pt-1">
        <input
          ref={logoInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            void invoice.pickLogo(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button type="button" variant="outline" size="sm" onClick={() => logoInput.current?.click()}>
          <ImagePlusIcon />
          {logoFile ? t.changeLogo : t.addLogo}
        </Button>
        {logoFile && (
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t.removeLogo} onClick={invoice.removeLogo}>
            <XIcon />
          </Button>
        )}
        <input
          type="color"
          aria-label={t.accent}
          value={data.accentColor}
          onChange={(e) => patch({ accentColor: e.target.value })}
          className="ml-auto h-8 w-10 cursor-pointer rounded-md border border-input bg-card p-0.5"
        />
      </div>
    </PanelGroup>
  );
}

function PartyGroups({ data, onPatch }: { data: InvoiceData; onPatch: Patch }) {
  const t = useMessages().tools["invoice-generator"].ui;

  return (
    <>
      <PanelGroup label={t.from}>
        <Input placeholder={t.issuerNamePlaceholder} value={data.issuerName} onChange={(e) => onPatch({ issuerName: e.target.value })} className="h-9" />
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder={t.taxIdPlaceholder} value={data.issuerTaxId} onChange={(e) => onPatch({ issuerTaxId: e.target.value })} className="h-9" />
          <Input placeholder={t.contactPlaceholder} value={data.issuerContact} onChange={(e) => onPatch({ issuerContact: e.target.value })} className="h-9" />
        </div>
      </PanelGroup>

      <PanelGroup label={t.to}>
        <Input placeholder={t.clientNamePlaceholder} value={data.clientName} onChange={(e) => onPatch({ clientName: e.target.value })} className="h-9" />
        <div className="grid grid-cols-2 gap-2">
          <Input placeholder={t.taxIdPlaceholder} value={data.clientTaxId} onChange={(e) => onPatch({ clientTaxId: e.target.value })} className="h-9" />
          <Input placeholder={t.contactPlaceholder} value={data.clientContact} onChange={(e) => onPatch({ clientContact: e.target.value })} className="h-9" />
        </div>
      </PanelGroup>
    </>
  );
}

function ItemsGroup({
  items,
  onUpdate,
  onAdd,
  onRemove,
}: {
  items: Item[];
  onUpdate: (rowId: string, changes: Partial<Item>) => void;
  onAdd: () => void;
  onRemove: (rowId: string) => void;
}) {
  const t = useMessages().tools["invoice-generator"].ui;

  return (
    <PanelGroup label={t.items}>
      <div className="grid gap-2.5">
        {items.map((item, idx) => (
          <div key={item.id} className="grid gap-1.5 rounded-lg border bg-card/60 p-2.5">
            <div className="flex items-center gap-1.5">
              <Input
                aria-label={`${t.description} ${idx + 1}`}
                placeholder={t.description}
                value={item.description}
                onChange={(e) => onUpdate(item.id, { description: e.target.value })}
                className="h-8 text-sm"
              />
              {items.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.removeItem}
                  onClick={() => onRemove(item.id)}
                >
                  <Trash2Icon />
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Input
                type="number"
                min={0}
                step="any"
                aria-label={`${t.qty} ${idx + 1}`}
                placeholder={t.qty}
                value={String(item.quantity)}
                onChange={(e) => onUpdate(item.id, { quantity: Number(e.target.value) })}
                className="h-8 text-sm tabular-nums"
              />
              <Input
                type="number"
                min={0}
                step="any"
                aria-label={`${t.unitPrice} ${idx + 1}`}
                placeholder={t.unitPrice}
                value={String(item.unitPrice)}
                onChange={(e) => onUpdate(item.id, { unitPrice: Number(e.target.value) })}
                className="h-8 text-sm tabular-nums"
              />
            </div>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={onAdd}>
          <PlusIcon />
          {t.addItem}
        </Button>
      </div>
    </PanelGroup>
  );
}

function TaxGroup({ data, onPatch }: { data: InvoiceData; onPatch: Patch }) {
  const t = useMessages().tools["invoice-generator"].ui;
  const id = useId();

  return (
    <PanelGroup label={t.taxAndNotes}>
      <div className="flex items-center gap-2">
        <Label htmlFor={`${id}-tax`} className="text-xs text-muted-foreground">
          {t.tax} (%)
        </Label>
        <Input
          id={`${id}-tax`}
          type="number"
          min={0}
          max={100}
          step="any"
          value={String(data.taxRate)}
          onChange={(e) => onPatch({ taxRate: Number(e.target.value) })}
          className="ml-auto h-8 w-24 text-right tabular-nums"
        />
      </div>
      <Textarea
        rows={2}
        placeholder={t.notesPlaceholder}
        value={data.notes}
        onChange={(e) => onPatch({ notes: e.target.value })}
        className="text-sm"
      />
    </PanelGroup>
  );
}
