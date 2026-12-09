import { cn } from "cn";
import { Fragment, type ReactNode, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { DownloadIcon, EraserIcon, FilePlus2Icon, ImagePlusIcon, PlusIcon, Trash2Icon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { NumberField } from "~/components/number-field";
import { ProfileSync, useProfileStart } from "~/components/profile-sync";
import { SavedNote } from "~/components/saved-note";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob } from "~/lib/download";
import { fileSlug } from "~/lib/files";
import { pngLogo } from "~/lib/logo";
import { parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob } from "~/lib/pdf-edit";
import { useLostCharacters } from "~/lib/printable";
import { joinContact, type Profile, splitContact, useProfile } from "~/lib/profile";
import { storedValue } from "~/lib/stored";
import {
  blankParty,
  buildInvoicePdf,
  type CurrencyCode,
  currencyCodes,
  currencyLabels,
  type DocumentKind,
  documentKinds,
  documentLocale,
  documentText,
  emptySettings,
  endDateLabel,
  type InvoiceView,
  invoiceView,
  localDate,
  nextNumber,
  oneCurrency,
  type Party,
  readLogo,
  readSettings,
  standardTax,
  startingCurrency,
  type Tax,
  validRate,
} from "./logic";

type Texts = Messages["tools"]["invoice-generator"]["ui"];
type LineText = { id: string; description: string; quantity: string; unitPrice: string };
type Draft = { number: string | null; issueDate: string | null; endDate: string; client: Party; lines: LineText[] };

const settings = storedValue("frikit:invoice-generator", readSettings, emptySettings);
const savedLogo = storedValue("frikit:invoice-generator:logo", readLogo, "");

function blankLine(id: string): LineText {
  return { id, description: "", quantity: "1", unitPrice: "" };
}

function freshDraft(): Draft {
  return { number: null, issueDate: null, endDate: "", client: blankParty, lines: [blankLine("first")] };
}

function numberOk(text: string, locale: string) {
  return text.trim() === "" || parseNumber(text, locale) !== null;
}

function changeIssuer(next: Partial<Party>) {
  settings.update((current) => ({ ...current, issuer: { ...current.issuer, ...next } }));
}

function issuerFrom(issuer: Party, profile: Profile): Party {
  const reached = [profile.address, profile.email, profile.phone, profile.website].some((value) => value.trim() !== "");
  const contact = splitContact(issuer.contact);
  return {
    name: profile.company || profile.name || issuer.name,
    taxId: profile.taxId || issuer.taxId,
    contact: reached
      ? joinContact({
          address: profile.address || contact.address,
          email: profile.email || contact.email,
          phone: profile.phone || contact.phone,
          website: profile.website || contact.website,
        })
      : issuer.contact,
  };
}

function takeProfile(profile: Profile) {
  settings.update((current) => ({ ...current, issuer: issuerFrom(current.issuer, profile), accent: profile.color || current.accent }));
  if (profile.logo) savedLogo.set(profile.logo);
}

function noIssuer(issuer: Party, logo: string) {
  return !issuer.name.trim() && !issuer.taxId.trim() && !issuer.contact.trim() && !logo;
}

function issuerFound(issuer: Party, accent: string, logo: string, profile: Profile): Partial<Profile> {
  const contact = splitContact(issuer.contact);
  const named = issuer.name.trim() !== "" && issuer.name.trim() === profile.name.trim() ? "name" : "company";
  return {
    [named]: issuer.name,
    taxId: issuer.taxId,
    ...contact,
    logo,
    color: accent === emptySettings.accent ? "" : accent,
  };
}

export default function InvoiceGenerator({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["invoice-generator"];
  const t = texts.ui;
  const saved = settings.use();
  const logo = savedLogo.use();
  const locale = useNumberLocale(lang);
  useProfileStart(() => noIssuer(settings.get().issuer, savedLogo.get()), takeProfile);
  const today = useBrowserValue(() => localDate(), "");
  const [draft, setDraft] = useState(freshDraft);
  const [exporting, setExporting] = useState(false);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState<{ file: File; signature: string } | null>(null);

  const kind = saved.kind;
  const currency = saved.currency ?? startingCurrency(lang, locale);
  const tax = saved.taxes[currency] ?? standardTax(currency, locale);
  const rate = tax.rate.trim() ? parseNumber(tax.rate, locale) : 0;
  const notes = saved.notes[kind] ?? "";
  const number = draft.number ?? nextNumber(saved.last[kind], t.prefixes[kind]);
  const docLocale = documentLocale(currency, lang, locale);
  const view = invoiceView(
    {
      kind,
      number,
      issueDate: draft.issueDate ?? today,
      endDate: draft.endDate,
      currency,
      tax: { name: tax.name, rate: rate ?? 0 },
      issuer: saved.issuer,
      client: draft.client,
      lines: draft.lines.map((line) => ({
        description: line.description,
        quantity: parseNumber(line.quantity, locale) ?? 0,
        unitPrice: parseNumber(line.unitPrice, locale) ?? 0,
      })),
      notes,
    },
    { kinds: t.kinds, issueDate: t.issueDate, validUntil: t.validUntil, dueDate: t.dueDate, tax: t.tax },
    docLocale,
  );
  const lost = useLostCharacters(documentText(view));
  const signature = JSON.stringify([view, saved.accent, logo]);
  const downloaded = done?.signature === signature ? done.file : null;
  const rateOk = validRate(rate);
  const numbersOk = rateOk && draft.lines.every((line) => numberOk(line.quantity, locale) && numberOk(line.unitPrice, locale));
  const hasSaved = logo !== "" || JSON.stringify(saved) !== JSON.stringify(emptySettings);

  function changeDraft(next: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  function changeLine(id: string, next: Partial<LineText>) {
    setDraft((current) => ({ ...current, lines: current.lines.map((line) => (line.id === id ? { ...line, ...next } : line)) }));
  }

  function changeKind(next: DocumentKind) {
    settings.update((current) => ({ ...current, kind: next }));
    changeDraft({ number: null });
  }

  function changeTax(next: Partial<Tax>) {
    settings.update((current) => ({
      ...current,
      taxes: { ...current.taxes, [currency]: { ...(current.taxes[currency] ?? standardTax(currency, locale)), ...next } },
    }));
  }

  async function download() {
    setExporting(true);
    setFailed(false);
    try {
      const bytes = await buildInvoicePdf(
        view,
        {
          client: t.to,
          description: t.description,
          qty: t.qty,
          unitPrice: t.unitPrice,
          amount: t.amount,
          subtotal: t.subtotal,
          total: t.total,
          notes: t.notes,
        },
        { accent: saved.accent, logo: logo || null, locale: docLocale },
      );
      const name = `${[fileSlug(view.title), fileSlug(view.number)].filter(Boolean).join("-")}.pdf`;
      const file = new File([pdfBlob(bytes)], name, { type: "application/pdf" });
      saveBlob(file, name);
      setDraft((current) => ({ ...current, number: view.number, issueDate: current.issueDate ?? today }));
      if (view.number) settings.update((current) => ({ ...current, last: { ...current.last, [kind]: view.number } }));
      setDone({ file, signature });
    } catch {
      setFailed(true);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Workspace>
      <Canvas aria-label={t.preview}>
        <CanvasBar title={[view.title, view.number].filter(Boolean).join(" ")} meta={view.total} />
        <div className="-m-1 p-1 @2xl/main:sticky @2xl/main:top-2 @2xl/main:max-h-[calc(100dvh-1rem)] @2xl/main:overflow-y-auto">
          <Sheet view={view} accent={saved.accent} logo={logo} t={t} />
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <DocumentGroup
          kind={kind}
          number={number}
          currency={currency}
          issueDate={draft.issueDate ?? today}
          endDate={draft.endDate}
          t={t}
          onKind={changeKind}
          onNumber={(next) => changeDraft({ number: next })}
          onCurrency={(next) => settings.update((current) => ({ ...current, currency: next }))}
          onIssueDate={(issueDate) => changeDraft({ issueDate })}
          onEndDate={(endDate) => changeDraft({ endDate })}
        />

        <IssuerGroup issuer={saved.issuer} accent={saved.accent} logo={logo} t={t} />

        <PanelGroup label={t.to}>
          <PartyFields
            party={draft.client}
            namePlaceholder={t.clientNamePlaceholder}
            t={t}
            onChange={(next) => setDraft((current) => ({ ...current, client: { ...current.client, ...next } }))}
          />
        </PanelGroup>

        <PanelGroup label={t.items}>
          {draft.lines.map((line, index) => (
            <LineFields
              key={line.id}
              line={line}
              index={index}
              removable={draft.lines.length > 1}
              locale={locale}
              t={t}
              onChange={(next) => changeLine(line.id, next)}
              onRemove={() => setDraft((current) => ({ ...current, lines: current.lines.filter((entry) => entry.id !== line.id) }))}
            />
          ))}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDraft((current) => ({ ...current, lines: [...current.lines, blankLine(crypto.randomUUID())] }))}
          >
            <PlusIcon />
            {t.addItem}
          </Button>
        </PanelGroup>

        <TaxGroup
          tax={tax}
          rateOk={rateOk}
          notes={notes}
          notesPlaceholder={t.notesPlaceholder[kind]}
          t={t}
          onTax={changeTax}
          onNotes={(value) => settings.update((current) => ({ ...current, notes: { ...current.notes, [kind]: value } }))}
        />

        <PanelResult>
          <p className="text-sm font-medium tabular-nums">
            {t.total}: {view.total}
          </p>
          <MainButton size="lg" className="w-full" disabled={!view.issuer.name || exporting} onClick={() => void download()}>
            <DownloadIcon />
            {t.downloadPdf}
          </MainButton>
          {!view.issuer.name && <p className="text-xs text-pretty text-muted-foreground">{t.issuerNeeded}</p>}
          {!numbersOk && <p className="text-xs text-pretty text-destructive">{t.badNumbers}</p>}
          {lost.length > 0 && <p className="text-xs text-pretty text-muted-foreground">{t.lost(lost.join(" "))}</p>}
          {failed && (
            <p role="alert" className="text-sm text-destructive">
              {t.exportFailed}
            </p>
          )}
          {downloaded && (
            <>
              <ContinueWith className="w-full justify-center" files={() => [downloaded]} />
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setDraft(freshDraft());
                  setDone(null);
                }}
              >
                <FilePlus2Icon />
                {t.newDocument}
              </Button>
            </>
          )}
          <Forget hasSaved={hasSaved} t={t} />
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function Sheet({ view, accent, logo, t }: { view: InvoiceView; accent: string; logo: string; t: Texts }) {
  return (
    <div className="mx-auto w-full max-w-[44rem] overflow-hidden rounded-xl border bg-white text-zinc-900 shadow-sm">
      <div className="h-2 w-full" style={{ backgroundColor: accent }} />
      <div className="grid gap-6 p-4 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 pb-5">
          <div className="flex min-w-0 items-start gap-3.5">
            {logo && <img src={logo} alt="" className="max-h-12 max-w-28 object-contain" />}
            <div className="grid min-w-0 gap-0.5 break-words">
              <p className={cn("text-base font-bold", !view.issuer.name && "text-zinc-400")}>{view.issuer.name || t.issuerNamePlaceholder}</p>
              {view.issuer.taxId && <p className="text-xs text-zinc-500">{view.issuer.taxId}</p>}
              {view.issuer.contact && <p className="text-xs whitespace-pre-line text-zinc-500">{view.issuer.contact}</p>}
            </div>
          </div>
          <div className="ml-auto text-right">
            <p className="text-xl font-bold tracking-tight uppercase" style={{ color: accent }}>
              {view.title}
            </p>
            {view.number && <p className="font-mono text-xs text-zinc-500">{view.number}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-4 text-xs">
          <div className="grid min-w-0 gap-0.5 break-words">
            {view.client && (
              <>
                <p className="font-semibold tracking-wider text-zinc-400 uppercase">{t.to}</p>
                {view.client.name && <p className="text-sm font-semibold text-zinc-900">{view.client.name}</p>}
                {view.client.taxId && <p className="text-zinc-500">{view.client.taxId}</p>}
                {view.client.contact && <p className="whitespace-pre-line text-zinc-500">{view.client.contact}</p>}
              </>
            )}
          </div>
          {view.dates.length > 0 && (
            <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-1 text-right">
              {view.dates.map((date) => (
                <Fragment key={date.label}>
                  <dt className="text-zinc-400">{date.label}</dt>
                  <dd className="font-medium text-zinc-800">{date.value}</dd>
                </Fragment>
              ))}
            </dl>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-zinc-100 text-xs text-zinc-500">
                <th className="rounded-l-md px-2 py-2 text-left font-semibold sm:px-3">{t.description}</th>
                <th className="px-1.5 py-2 text-right font-semibold sm:px-2">{t.qty}</th>
                <th className="px-1.5 py-2 text-right font-semibold sm:px-2">{t.unitPrice}</th>
                <th className="rounded-r-md px-2 py-2 text-right font-semibold sm:px-3">{t.amount}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 tabular-nums">
              {view.rows.map((row, index) => (
                <tr key={index}>
                  <td className="px-2 py-2.5 break-words text-zinc-800 sm:px-3">{row.description}</td>
                  <td className="px-1.5 py-2.5 text-right text-zinc-600 sm:px-2">{row.quantity}</td>
                  <td className="px-1.5 py-2.5 text-right whitespace-nowrap text-zinc-600 sm:px-2">{row.unitPrice}</td>
                  <td className="px-2 py-2.5 text-right font-medium whitespace-nowrap text-zinc-900 sm:px-3">{row.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <div className="grid w-full max-w-64 gap-1.5 text-sm tabular-nums">
            <div className="flex justify-between gap-3 text-zinc-500">
              <span>{t.subtotal}</span>
              <span className="text-zinc-800">{view.subtotal}</span>
            </div>
            {view.tax && (
              <div className="flex justify-between gap-3 text-zinc-500">
                <span>{view.tax.label}</span>
                <span className="whitespace-nowrap text-zinc-800">{view.tax.amount}</span>
              </div>
            )}
            <div className="mt-1 flex justify-between gap-3 rounded-lg bg-zinc-100 px-3 py-2 text-base font-bold">
              <span>{t.total}</span>
              <span className="whitespace-nowrap" style={{ color: accent }}>
                {view.total}
              </span>
            </div>
          </div>
        </div>

        {view.notes && (
          <div className="border-t border-zinc-200 pt-4 text-xs text-zinc-500">
            <p className="mb-1 font-semibold tracking-wider text-zinc-400 uppercase">{t.notes}</p>
            <p className="whitespace-pre-line">{view.notes}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ id, label, className, children }: { id: string; label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("grid min-w-0 gap-1", className)}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

function DocumentGroup({
  kind,
  number,
  currency,
  issueDate,
  endDate,
  t,
  onKind,
  onNumber,
  onCurrency,
  onIssueDate,
  onEndDate,
}: {
  kind: DocumentKind;
  number: string;
  currency: CurrencyCode;
  issueDate: string;
  endDate: string;
  t: Texts;
  onKind: (kind: DocumentKind) => void;
  onNumber: (number: string) => void;
  onCurrency: (currency: CurrencyCode) => void;
  onIssueDate: (date: string) => void;
  onEndDate: (date: string) => void;
}) {
  const id = useId();
  const endLabel = endDateLabel(kind, t);

  return (
    <PanelGroup label={t.documentType} labelId={`${id}-kind`}>
      <SegmentedControl
        aria-labelledby={`${id}-kind`}
        value={kind}
        onValueChange={onKind}
        options={documentKinds.map((value) => ({ value, label: t.kinds[value] }))}
      />
      <div className="grid grid-cols-2 gap-2 pt-1">
        <Field id={`${id}-number`} label={t.number}>
          <Input id={`${id}-number`} value={number} onChange={(event) => onNumber(event.target.value)} className="h-9 min-w-0" />
        </Field>
        <Field id={`${id}-currency`} label={t.currency}>
          <Select
            value={currency}
            onValueChange={(next) => {
              const code = oneCurrency(next);
              if (code) onCurrency(code);
            }}
          >
            <SelectTrigger id={`${id}-currency`} className="h-9 w-full min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {currencyCodes.map((code) => (
                <SelectItem key={code} value={code} label={currencyLabels[code]}>
                  {currencyLabels[code]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id={`${id}-issue`} label={t.issueDate}>
          <Input
            id={`${id}-issue`}
            type="date"
            value={issueDate}
            onChange={(event) => onIssueDate(event.target.value)}
            className="h-9 min-w-0 px-2 text-xs tabular-nums"
          />
        </Field>
        {endLabel && (
          <Field id={`${id}-end`} label={endLabel}>
            <Input
              id={`${id}-end`}
              type="date"
              value={endDate}
              onChange={(event) => onEndDate(event.target.value)}
              className="h-9 min-w-0 px-2 text-xs tabular-nums"
            />
          </Field>
        )}
      </div>
    </PanelGroup>
  );
}

function IssuerGroup({ issuer, accent, logo, t }: { issuer: Party; accent: string; logo: string; t: Texts }) {
  const input = useRef<HTMLInputElement>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const profile = useProfile();
  const next = issuerFrom(issuer, profile);
  const usable =
    next.name !== issuer.name ||
    next.taxId !== issuer.taxId ||
    next.contact !== issuer.contact ||
    (profile.logo !== "" && profile.logo !== logo) ||
    (profile.color !== "" && profile.color !== accent);

  async function pick(file: File | undefined) {
    if (!file) return;
    try {
      savedLogo.set(await pngLogo(file));
      setLogoFailed(false);
    } catch {
      setLogoFailed(true);
    }
  }

  return (
    <PanelGroup label={t.from} value={<ProfileSync found={issuerFound(issuer, accent, logo, profile)} usable={usable} onUse={takeProfile} />}>
      <PartyFields party={issuer} namePlaceholder={t.issuerNamePlaceholder} t={t} onChange={changeIssuer} />
      <div className="flex items-center gap-2 pt-1">
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            void pick(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <Button variant="outline" size="sm" onClick={() => input.current?.click()}>
          <ImagePlusIcon />
          {logo ? t.changeLogo : t.addLogo}
        </Button>
        {logo && (
          <Button variant="ghost" size="icon-sm" aria-label={t.removeLogo} onClick={() => savedLogo.clear()}>
            <XIcon />
          </Button>
        )}
        <input
          type="color"
          aria-label={t.accent}
          value={accent}
          onChange={(event) => settings.update((current) => ({ ...current, accent: event.target.value }))}
          className="ml-auto h-8 w-10 cursor-pointer rounded-md border border-input bg-card p-0.5"
        />
      </div>
      {logoFailed && (
        <p role="alert" className="text-xs text-pretty text-destructive">
          {t.logoFailed}
        </p>
      )}
    </PanelGroup>
  );
}

function PartyFields({
  party,
  namePlaceholder,
  t,
  onChange,
}: {
  party: Party;
  namePlaceholder: string;
  t: Texts;
  onChange: (next: Partial<Party>) => void;
}) {
  return (
    <>
      <Input aria-label={namePlaceholder} placeholder={namePlaceholder} value={party.name} onChange={(event) => onChange({ name: event.target.value })} className="h-9" />
      <Input aria-label={t.taxIdPlaceholder} placeholder={t.taxIdPlaceholder} value={party.taxId} onChange={(event) => onChange({ taxId: event.target.value })} className="h-9" />
      <Textarea
        aria-label={t.contactPlaceholder}
        rows={2}
        placeholder={t.contactPlaceholder}
        value={party.contact}
        onChange={(event) => onChange({ contact: event.target.value })}
        className="min-h-16 text-sm"
      />
    </>
  );
}

function LineFields({
  line,
  index,
  removable,
  locale,
  t,
  onChange,
  onRemove,
}: {
  line: LineText;
  index: number;
  removable: boolean;
  locale: string;
  t: Texts;
  onChange: (next: Partial<LineText>) => void;
  onRemove: () => void;
}) {
  const id = useId();

  return (
    <div className="grid gap-2 rounded-lg border bg-card/60 p-2.5">
      <div className="flex items-center gap-1.5">
        <Input
          aria-label={`${t.description} ${index + 1}`}
          placeholder={t.description}
          value={line.description}
          onChange={(event) => onChange({ description: event.target.value })}
          className="h-9 min-w-0"
        />
        {removable && (
          <Button variant="ghost" size="icon-sm" aria-label={t.removeItem(index + 1)} onClick={onRemove}>
            <Trash2Icon />
          </Button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field id={`${id}-qty`} label={t.qty}>
          <NumberField
            id={`${id}-qty`}
            value={line.quantity}
            onChange={(quantity) => onChange({ quantity })}
            aria-invalid={!numberOk(line.quantity, locale)}
            className="h-9 w-full md:text-[15px]"
          />
        </Field>
        <Field id={`${id}-price`} label={t.unitPrice}>
          <NumberField
            id={`${id}-price`}
            value={line.unitPrice}
            placeholder="0"
            onChange={(unitPrice) => onChange({ unitPrice })}
            aria-invalid={!numberOk(line.unitPrice, locale)}
            className="h-9 w-full md:text-[15px]"
          />
        </Field>
      </div>
    </div>
  );
}

function TaxGroup({
  tax,
  rateOk,
  notes,
  notesPlaceholder,
  t,
  onTax,
  onNotes,
}: {
  tax: Tax;
  rateOk: boolean;
  notes: string;
  notesPlaceholder: string;
  t: Texts;
  onTax: (next: Partial<Tax>) => void;
  onNotes: (notes: string) => void;
}) {
  const id = useId();

  return (
    <PanelGroup label={t.taxAndNotes}>
      <div className="grid grid-cols-[1fr_6.5rem] gap-2">
        <Field id={`${id}-tax`} label={t.taxName}>
          <Input id={`${id}-tax`} placeholder={t.taxNamePlaceholder} value={tax.name} onChange={(event) => onTax({ name: event.target.value })} className="h-9 min-w-0" />
        </Field>
        <Field id={`${id}-rate`} label={t.taxRate}>
          <NumberField id={`${id}-rate`} value={tax.rate} placeholder="0" onChange={(rate) => onTax({ rate })} aria-invalid={!rateOk} className="h-9 w-full md:text-[15px]" />
        </Field>
      </div>
      <Field id={`${id}-notes`} label={t.notes}>
        <Textarea
          id={`${id}-notes`}
          rows={3}
          placeholder={notesPlaceholder}
          value={notes}
          onChange={(event) => onNotes(event.target.value)}
          className="min-h-20 text-sm"
        />
      </Field>
    </PanelGroup>
  );
}

function Forget({ hasSaved, t }: { hasSaved: boolean; t: Texts }) {
  const [asking, setAsking] = useState(false);

  if (asking && hasSaved) {
    return (
      <div className="grid gap-2.5 rounded-lg border p-3">
        <p className="text-sm text-pretty">{t.forgetQuestion}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              settings.clear();
              savedLogo.clear();
              setAsking(false);
            }}
          >
            {t.confirmForget}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAsking(false)}>
            {t.keep}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid justify-items-start gap-1.5">
      <SavedNote saved={t.savedHere} unsaved={t.notSaved} manage={t.manage} />
      <Button variant="ghost" size="sm" className="-ml-2" disabled={!hasSaved} onClick={() => setAsking(true)}>
        <EraserIcon />
        {t.forget}
      </Button>
    </div>
  );
}
