import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { SeverityMark } from "~/components/severity-mark";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { buildUtmLinks, emptyValues, missingFields, type UtmField, utmFields, type UtmLink, type UtmValues } from "./logic";

const suggestions: Partial<Record<UtmField, string[]>> = {
  source: ["google", "facebook", "instagram", "tiktok", "linkedin", "newsletter", "whatsapp"],
  medium: ["cpc", "email", "social", "paid_social", "display", "affiliate", "referral"],
};

function Field({ id, field, value, onChange }: { id: string; field: UtmField; value: string; onChange: (value: string) => void }) {
  const t = useMessages().tools["utm-builder"].ui;
  const options = suggestions[field];
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={`${id}-${field}`} className="flex-wrap gap-x-2 gap-y-1">
        {t.fields[field]}
        <span className="font-mono text-xs font-normal text-muted-foreground">utm_{field}</span>
        {field === "source" && <span className="text-xs font-normal text-muted-foreground">({t.required})</span>}
      </Label>
      <Input
        id={`${id}-${field}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t.placeholders[field]}
        list={options ? `${id}-${field}-options` : undefined}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
      />
      {options && (
        <datalist id={`${id}-${field}-options`}>
          {options.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      )}
    </div>
  );
}

function Links({ id, links }: { id: string; links: UtmLink[] }) {
  const t = useMessages().tools["utm-builder"].ui;
  const built = links.flatMap((link) => (link.url ? [link.url] : []));
  const readable = links.some((link) => link.shown !== link.url);
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-4">
        <span id={`${id}-result`} className="text-sm font-medium">
          {t.result}
        </span>
        <CopyButton size="sm" value={built.join("\n")} label={built.length > 1 ? t.copyAll : undefined} />
      </div>
      <ol aria-labelledby={`${id}-result`} className="divide-y rounded-xl border bg-card">
        {links.map((link) => (
          <li key={link.line} className="px-4 py-3 font-mono text-[13px] leading-relaxed break-all">
            {link.shown ?? <span className="font-sans text-sm text-destructive">{t.notUrl(link.base)}</span>}
          </li>
        ))}
      </ol>
      {readable && <p className="text-sm text-pretty text-muted-foreground">{t.readable}</p>}
    </div>
  );
}

export default function UtmBuilder() {
  const t = useMessages().tools["utm-builder"].ui;
  const id = useId();
  const [text, setText] = useState("");
  const [values, setValues] = useState<UtmValues>(emptyValues);
  const [clean, setClean] = useState(true);
  const links = useMemo(() => buildUtmLinks(text, values, clean), [text, values, clean]);
  const ready = values.source.trim() !== "";
  const missing = missingFields(values);

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-urls`}>{t.urls}</Label>
        <Textarea
          id={`${id}-urls`}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t.urlsPlaceholder}
          aria-describedby={`${id}-urls-hint`}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          className="min-h-24 font-mono text-[13px] leading-relaxed md:text-[13px]"
        />
        <p id={`${id}-urls-hint`} className="text-sm text-muted-foreground">
          {t.urlsHint}
        </p>
      </div>
      <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {utmFields.map((field) => (
          <Field key={field} id={id} field={field} value={values[field]} onChange={(value) => setValues({ ...values, [field]: value })} />
        ))}
      </div>
      <Label className="w-fit font-normal">
        <Checkbox checked={clean} onCheckedChange={(checked) => setClean(checked === true)} />
        {t.clean}
      </Label>
      {ready && missing.length > 0 && (
        <p aria-live="polite" className="flex items-start gap-2 text-sm text-pretty">
          <span aria-hidden="true">
            <SeverityMark severity="warning" label="" />
          </span>
          {missing.length === 2 ? t.missing.both : t.missing[missing[0]]}
        </p>
      )}
      {links.length > 0 &&
        (ready ? <Links id={id} links={links} /> : <p className="text-sm text-muted-foreground">{t.needSource}</p>)}
    </div>
  );
}
