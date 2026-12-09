import { cn } from "cn";
import { useEffect, useId, useRef } from "react";
import { FileCheckIcon, LoaderCircleIcon } from "~/components/icons";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { vocabulary } from "./labels";
import type { SatQuery } from "./model";
import { type SatCheck, satReading, satSummary } from "./sat";

const sentFields: (keyof SatQuery)[] = ["uuid", "issuer", "receiver", "total", "seal"];

export function SatConsent({
  queries,
  locale,
  onSend,
  onCancel,
}: {
  queries: SatQuery[];
  locale: string;
  onSend: () => void;
  onCancel: () => void;
}) {
  const t = useMessages().tools["invoice-xml"].ui.sat;
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const only = queries.length === 1 ? queries[0] : undefined;
  return (
    <section aria-labelledby={id} className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-4 sm:p-5">
      <h2 id={id} ref={heading} tabIndex={-1} className="font-semibold outline-none">
        {t.title(queries.length.toLocaleString(locale), queries.length)}
      </h2>
      <p className="text-sm text-pretty text-muted-foreground">{t.sends(queries.length)}</p>
      {only && (
        <dl className="grid grid-cols-1 gap-y-2 text-sm sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-6 sm:gap-y-1.5">
          {sentFields.map((field) => (
            <div key={field} className="grid grid-cols-1 sm:col-span-2 sm:grid-cols-subgrid">
              <dt className="text-muted-foreground">{t.fields[field]}</dt>
              <dd className="font-mono text-[13px] break-all">{only[field]}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={onSend}>
          <FileCheckIcon />
          {t.send}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t.cancel}
        </Button>
      </div>
    </section>
  );
}

export function SatResult({ check, lang, locale }: { check: SatCheck; lang: Lang; locale: string }) {
  const t = useMessages().tools["invoice-xml"].ui.sat;
  if (check.kind === "checking") {
    return (
      <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircleIcon aria-hidden className="size-4 animate-spin" />
        {t.checking}
      </p>
    );
  }
  if (check.kind === "failed") return <p className="mt-3 text-sm text-muted-foreground">{t.failures[check.reason]}</p>;
  const reading = satReading(check.answer, vocabulary[lang]);
  const text = t.status(reading.text);
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(check.at);
  return (
    <div className="mt-3 grid grid-cols-1 gap-1 text-sm">
      <p className="flex items-center gap-2">
        {reading.state && (
          <span aria-hidden="true">
            <StatusMark ok={reading.state === "active"} label={text} />
          </span>
        )}
        {text}
      </p>
      <div className={cn("grid grid-cols-1 gap-1", reading.state && "pl-7")}>
        {reading.details.length > 0 && <p>{reading.details.join(" · ")}</p>}
        {reading.listed && <p className="text-destructive">{reading.listed}</p>}
        <p className="text-[13px] text-muted-foreground">{t.checkedAt(when)}</p>
      </div>
    </div>
  );
}

export function SatOutcome({ check, lang }: { check: SatCheck; lang: Lang }) {
  const t = useMessages().tools["invoice-xml"].ui.sat;
  if (check.kind === "checking") {
    return (
      <span className="inline-flex items-center text-muted-foreground">
        <LoaderCircleIcon aria-hidden className="size-3.5 animate-spin" />
        <span className="sr-only">{t.checking}</span>
      </span>
    );
  }
  if (check.kind === "failed") return <span className="text-muted-foreground">{t.noAnswer}</span>;
  const vocab = vocabulary[lang];
  const reading = satReading(check.answer, vocab);
  const ok = reading.state === "active" && !reading.listed;
  return (
    <span title={satSummary(check.answer, vocab)} className={cn("inline-flex items-center gap-1.5", !ok && reading.state && "text-destructive")}>
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", ok ? "bg-success" : reading.state ? "bg-destructive" : "bg-muted-foreground")} />
      {reading.text}
    </span>
  );
}
