import { useDeferredValue, useId, useMemo, useState } from "react";
import { type Severity, SeverityMark } from "~/components/severity-mark";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { langs, type Lang } from "~/lib/paths";
import { type Density, densityOf, type KeywordCheck, type KeywordStatus, keywordIn, looksLikeHtml, prepare, type Term, visibleText } from "./logic";

type View = "single" | "pairs" | "triples";

const views: View[] = ["single", "pairs", "triples"];
const severities: Record<KeywordStatus, Severity> = { missing: "warning", present: "ok", repeated: "warning" };

function useFormat(lang: Lang) {
  const locale = useNumberLocale(lang);
  const percent = useMemo(() => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 }), [locale]);
  const list = useMemo(() => new Intl.ListFormat(lang, { type: "conjunction" }), [lang]);
  return {
    locale,
    number: (value: number) => formatNumber(value, locale),
    percent: (value: number) => percent.format(value / 100),
    list: (items: string[]) => list.format(items),
  };
}

type Format = ReturnType<typeof useFormat>;

function Stats({ density, found, format }: { density: Density; found: KeywordCheck | null; format: Format }) {
  const t = useMessages().tools["keyword-density"].ui;
  const items = [
    { label: t.words, value: format.number(density.words) },
    { label: t.unique, value: format.number(density.unique) },
    ...(found
      ? [
          { label: t.countLabel, value: format.number(found.count) },
          { label: t.density, value: format.percent(found.percent) },
        ]
      : []),
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-[13px] text-muted-foreground">{item.label}</dt>
          <dd className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function KeywordLine({ found, format }: { found: KeywordCheck; format: Format }) {
  const t = useMessages().tools["keyword-density"].ui;
  const severity = severities[found.status];
  return (
    <p aria-live="polite" className="flex items-start gap-2 text-pretty">
      <span aria-hidden="true" className="pt-0.5">
        <SeverityMark severity={severity} label={t.keyword} />
      </span>
      <span>{t.status[found.status](t.timesCount(found.count, format.number(found.count)), format.percent(found.percent))}</span>
    </p>
  );
}

function TermTable({ terms, heading, format }: { terms: Term[]; heading: string; format: Format }) {
  const t = useMessages().tools["keyword-density"].ui;
  if (terms.length === 0) return <p className="text-sm text-muted-foreground">{t.noRepeats}</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-muted-foreground">
          <th scope="col" className="w-8 py-2 pr-3 font-normal">
            #
          </th>
          <th scope="col" className="py-2 pr-4 font-normal">
            {heading}
          </th>
          <th scope="col" className="py-2 pr-4 text-right font-normal">
            {t.countLabel}
          </th>
          <th scope="col" className="py-2 text-right font-normal">
            {t.density}
          </th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {terms.map((term, index) => (
          <tr key={term.forms.join("|")}>
            <td className="py-2 pr-3 align-top text-muted-foreground tabular-nums">{format.number(index + 1)}</td>
            <td className="py-2 pr-4 break-words">
              {term.term}
              {term.forms.length > 1 && <span className="block text-xs text-muted-foreground">{t.alsoAs(format.list(term.forms.slice(1)))}</span>}
            </td>
            <td className="py-2 pr-4 text-right align-top whitespace-nowrap tabular-nums">{format.number(term.count)}</td>
            <td className="py-2 text-right align-top whitespace-nowrap tabular-nums">{format.percent(term.percent)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Results({ density, format }: { density: Density; format: Format }) {
  const t = useMessages().tools["keyword-density"].ui;
  const [view, setView] = useState<View>("single");
  return (
    <Tabs value={view} onValueChange={(value) => setView(views.find((option) => option === value) ?? "single")}>
      <TabsList variant="line" className="-ml-1.5">
        {views.map((value) => (
          <TabsTrigger key={value} value={value} className="px-2 text-[15px]">
            {t.views[value]}
          </TabsTrigger>
        ))}
      </TabsList>
      {views.map((value) => (
        <TabsContent key={value} value={value} className="pt-3">
          <TermTable terms={density[value]} heading={value === "single" ? t.word : t.phrase} format={format} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

export default function KeywordDensity({ lang }: { lang: Lang }) {
  const t = useMessages().tools["keyword-density"].ui;
  const id = useId();
  const format = useFormat(lang);
  const [text, setText] = useState("");
  const [chosenLanguage, setLanguage] = useState<Lang | null>(null);
  const language = chosenLanguage ?? lang;
  const [ignoreCommon, setIgnoreCommon] = useState(true);
  const [keyword, setKeyword] = useState("");
  const shownText = useDeferredValue(text);
  const html = useMemo(() => looksLikeHtml(shownText), [shownText]);
  const prepared = useMemo(() => prepare(html ? visibleText(shownText) : shownText, format.locale), [html, shownText, format.locale]);
  const density = useMemo(() => densityOf(prepared, language, ignoreCommon), [prepared, language, ignoreCommon]);
  const found = useMemo(() => keywordIn(prepared, keyword, format.locale, language), [prepared, keyword, format.locale, language]);
  const languageItems = langs.map((value) => ({ value, label: t.languages[value] }));

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <label htmlFor={`${id}-text`} className="sr-only">
          {t.label}
        </label>
        <Textarea
          id={`${id}-text`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t.placeholder}
          aria-describedby={`${id}-note`}
          className="min-h-64 p-4 md:text-base"
        />
        <p id={`${id}-note`} aria-live="polite" className="text-sm text-pretty text-muted-foreground">
          {html ? t.htmlNote : t.note}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-language`}>{t.language}</Label>
          <Select items={languageItems} value={language} onValueChange={(next: Lang | null) => next && setLanguage(next)}>
            <SelectTrigger id={`${id}-language`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {languageItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Label className="flex w-fit items-center gap-2 pt-1 text-sm font-normal">
            <Checkbox checked={ignoreCommon} onCheckedChange={(checked) => setIgnoreCommon(checked === true)} />
            {t.ignoreCommon}
          </Label>
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-keyword`}>
            {t.keyword} <span className="font-normal text-muted-foreground">({t.optional})</span>
          </Label>
          <Input
            id={`${id}-keyword`}
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={t.keywordPlaceholder}
            autoComplete="off"
          />
        </div>
      </div>
      {density.words > 0 && (
        <div className="grid gap-6">
          <Stats density={density} found={found} format={format} />
          {found && <KeywordLine found={found} format={format} />}
          {html && <p className="text-sm text-pretty text-muted-foreground">{t.note}</p>}
          <Results density={density} format={format} />
        </div>
      )}
    </div>
  );
}
