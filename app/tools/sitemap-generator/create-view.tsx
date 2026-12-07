import { useDeferredValue, useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { SeverityMark } from "~/components/severity-mark";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { preview } from "~/lib/text";
import {
  changeFrequencies,
  type ChangeFrequency,
  type Defaults,
  isFrequency,
  isW3cDate,
  limits,
  localDate,
  priorities,
  readList,
  type SitemapFile,
  type Skipped,
  sitemapFiles,
} from "./logic";

const unset = "unset";
const shownSkipped = 5;

type Choice = { value: string; label: string };

function today() {
  return localDate(new Date());
}

function xmlBlob(file: SitemapFile) {
  return new Blob([file.xml], { type: "application/xml" });
}

function ChoiceField({ id, label, items, value, onChange }: { id: string; label: string; items: Choice[]; value: string; onChange: (value: string) => void }) {
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select items={items} value={value} onValueChange={(next: string | null) => next && onChange(next)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function SkippedList({ skipped, locale }: { skipped: Skipped[]; locale: string }) {
  const t = useMessages().tools["sitemap-generator"].ui;
  if (skipped.length === 0) return null;
  const hidden = skipped.length - shownSkipped;
  return (
    <div className="grid gap-1 text-sm text-destructive">
      <p className="font-medium">{t.skippedTitle(skipped.length, formatNumber(skipped.length, locale))}</p>
      <ul className="grid gap-1">
        {skipped.slice(0, shownSkipped).map((item) => (
          <li key={item.line} className="wrap-anywhere">
            {t.line(formatNumber(item.line, locale))}: {t.skipped[item.problem](item.text, formatNumber(limits.urlLength, locale))}
          </li>
        ))}
        {hidden > 0 && <li>{t.more(hidden, formatNumber(hidden, locale))}</li>}
      </ul>
    </div>
  );
}

function Output({ files, count, hosts, locale }: { files: SitemapFile[]; count: number; hosts: number; locale: string }) {
  const t = useMessages().tools["sitemap-generator"].ui;
  const [main] = files;
  const shown = useMemo(() => preview(main.xml), [main]);
  const parts = files.filter((file) => file.kind === "urlset").length;

  function download() {
    if (files.length === 1) return saveBlob(xmlBlob(main), main.name);
    return saveFiles(files.map((file) => ({ name: file.name, blob: xmlBlob(file) })), t.zipName);
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium">{t.summary(count, formatNumber(count, locale), parts, formatNumber(parts, locale))}</p>
        <div className="flex gap-2">
          {files.length === 1 && <CopyButton size="sm" value={main.xml} />}
          <MainButton size="sm" onClick={download}>
            <DownloadIcon />
            {t.download}
          </MainButton>
        </div>
      </div>
      {hosts > 1 && (
        <p className="flex items-start gap-2 text-sm">
          <span aria-hidden="true">
            <SeverityMark severity="warning" label="" />
          </span>
          {t.hosts}
        </p>
      )}
      {files.length > 1 && <p className="text-sm text-muted-foreground">{t.indexHint}</p>}
      <pre translate="no" className="max-h-96 overflow-auto rounded-lg border bg-card px-4 py-3 font-mono text-[13px] leading-relaxed whitespace-pre">
        {shown.text}
      </pre>
      {shown.cut && <p className="text-sm text-muted-foreground">{t.cut}</p>}
    </div>
  );
}

function useDefaults(lang: Lang) {
  const t = useMessages().tools["sitemap-generator"].ui;
  const locale = useNumberLocale(lang);
  const date = useBrowserValue<string | null>(today, null);
  const [dated, setDated] = useState(false);
  const [dateText, setDateText] = useState<string | null>(null);
  const [frequency, setFrequency] = useState(unset);
  const [priority, setPriority] = useState(unset);
  const lastmod = dateText ?? date ?? "";
  const defaults = useMemo<Defaults>(
    () => ({
      ...(dated && isW3cDate(lastmod) ? { lastmod } : {}),
      ...(isFrequency(frequency) ? { changefreq: frequency } : {}),
      ...(priority !== unset ? { priority } : {}),
    }),
    [dated, lastmod, frequency, priority],
  );
  const frequencies: Choice[] = [{ value: unset, label: t.unset }, ...changeFrequencies.map((value: ChangeFrequency) => ({ value, label: t.frequencies[value] }))];
  const priorityItems: Choice[] = [
    { value: unset, label: t.unset },
    ...priorities.map((value) => ({ value, label: Number(value).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })),
  ];
  const fields = { dated, setDated, lastmod, setDateText, frequency, setFrequency, frequencies, priority, setPriority, priorityItems };
  return { defaults, fields, locale };
}

type Fields = ReturnType<typeof useDefaults>["fields"];

function DefaultsFields({ fields }: { fields: Fields }) {
  const t = useMessages().tools["sitemap-generator"].ui;
  const id = useId();
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Label className="w-fit font-normal">
          <Checkbox checked={fields.dated} onCheckedChange={(checked) => fields.setDated(checked === true)} />
          {t.lastmodToggle}
        </Label>
        <Input
          type="date"
          aria-label={t.lastmod}
          value={fields.lastmod}
          disabled={!fields.dated}
          onChange={(event) => fields.setDateText(event.target.value)}
          className="w-auto tabular-nums"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChoiceField id={`${id}-frequency`} label={t.changefreq} items={fields.frequencies} value={fields.frequency} onChange={fields.setFrequency} />
        <ChoiceField id={`${id}-priority`} label={t.priority} items={fields.priorityItems} value={fields.priority} onChange={fields.setPriority} />
      </div>
      <p className="text-sm text-muted-foreground">{t.defaultsHint}</p>
    </div>
  );
}

export function CreateSitemap({ lang }: { lang: Lang }) {
  const t = useMessages().tools["sitemap-generator"].ui;
  const id = useId();
  const [text, setText] = useState("");
  const { defaults, fields, locale } = useDefaults(lang);
  const deferred = useDeferredValue(text);
  const list = useMemo(() => readList(deferred, defaults), [deferred, defaults]);
  const files = useMemo(() => sitemapFiles(list.entries), [list]);
  const looksLikeXml = deferred.trimStart().startsWith("<");

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-urls`}>{t.urls}</Label>
        <Textarea
          id={`${id}-urls`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t.urlsPlaceholder}
          aria-describedby={`${id}-hint`}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          className="min-h-40 font-mono text-[13px] leading-relaxed md:text-[13px]"
        />
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {t.urlsHint}
        </p>
      </div>
      <DefaultsFields fields={fields} />
      {looksLikeXml ? <p className="text-sm">{t.looksLikeXml}</p> : <SkippedList skipped={list.skipped} locale={locale} />}
      {files.length > 0 && <Output files={files} count={list.entries.length} hosts={list.hosts} locale={locale} />}
    </div>
  );
}
