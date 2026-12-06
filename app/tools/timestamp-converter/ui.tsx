import { cn } from "cn";
import { useId, useState, useSyncExternalStore } from "react";
import { CopyButton } from "~/components/copy-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { useSettledProblem } from "~/lib/settled-problem";
import { dayFirstIn, type Description, describeTime, localTimeZone, type Reading, readTime, type Unit } from "./logic";

type Row = "seconds" | "milliseconds" | "local" | "utc" | "iso" | "rfc2822" | "relative";

const fromTimestamp: Row[] = ["local", "utc", "iso", "rfc2822", "relative", "seconds", "milliseconds"];
const fromDate: Row[] = ["seconds", "milliseconds", "local", "utc", "iso", "rfc2822", "relative"];
const machine = new Set<Row>(["seconds", "milliseconds", "iso", "rfc2822"]);

function subscribeToSeconds(onChange: () => void) {
  let timer = setTimeout(tick, 1000 - (Date.now() % 1000));
  function tick() {
    onChange();
    timer = setTimeout(tick, 1000 - (Date.now() % 1000));
  }
  return () => clearTimeout(timer);
}

function currentSecond() {
  return Math.floor(Date.now() / 1000) * 1000;
}

function useClock() {
  return useSyncExternalStore(subscribeToSeconds, currentSecond, () => null);
}

function seconds(ms: number) {
  return String(Math.floor(ms / 1000));
}

function useTimeText(now: number | null) {
  const [edited, setText] = useState<string | null>(null);
  if (edited === null && now !== null) setText(seconds(now));
  return [edited ?? "", setText] as const;
}

function useShownTime(reading: Reading) {
  const found = reading.kind === "timestamp" || reading.kind === "date" ? reading : null;
  const [kept, setKept] = useState(found);
  if (found && (found.ms !== kept?.ms || found.kind !== kept.kind)) setKept(found);
  return reading.kind === "empty" ? null : (found ?? kept);
}

function TimeTable({
  kind,
  described,
  timeZone,
  dimmed,
}: {
  kind: "timestamp" | "date";
  described: Description;
  timeZone: string;
  dimmed: boolean;
}) {
  const t = useMessages().tools["timestamp-converter"].ui;
  const values: Record<Row, string> = {
    ...described,
    seconds: String(described.seconds),
    milliseconds: String(described.milliseconds),
  };

  return (
    <dl className={cn("divide-y border-y transition-opacity duration-200", dimmed && "opacity-50")}>
      {(kind === "date" ? fromDate : fromTimestamp).map((row) => (
        <div
          key={row}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto]"
        >
          <dt className="text-sm text-muted-foreground">
            {t.rows[row]}
            {row === "local" && (
              <>
                <span className="block text-[13px] break-words">{timeZone}</span>
                <span className="block text-[13px]">{described.offset}</span>
              </>
            )}
          </dt>
          <dd
            className={cn(
              "col-span-2 row-start-2 min-w-0 break-words sm:col-span-1 sm:col-start-2 sm:row-start-1",
              machine.has(row) ? "font-mono text-[14px] tabular-nums" : "text-[15px] first-letter:uppercase",
            )}
          >
            {values[row]}
          </dd>
          <dd className="col-start-2 row-start-1 sm:col-start-3">
            {row !== "relative" && <CopyButton size="sm" value={values[row]} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function TimestampConverter({ lang }: { lang: Lang }) {
  const t = useMessages().tools["timestamp-converter"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const now = useClock();
  const timeZone = useBrowserValue(localTimeZone, "UTC");
  const [text, setText] = useTimeText(now);
  const reading = readTime(text, { timeZone, dayFirst: dayFirstIn(locale) });
  const shown = useShownTime(reading);
  const problem = useSettledProblem(reading.kind === "invalid" || reading.kind === "range", text);
  const described = shown ? describeTime(shown.ms, { timeZone, locale, now: now ?? shown.ms }) : null;

  function hint() {
    if (reading.kind === "timestamp") return t.readAs[reading.unit satisfies Unit];
    if (reading.kind === "date") return reading.zoned ? t.zonedDate : t.localDate(timeZone);
    return problem && (reading.kind === "invalid" || reading.kind === "range") ? t[reading.kind] : "";
  }

  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-time`}>{t.label}</Label>
        <div className="flex gap-2">
          <Input
            id={`${id}-time`}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t.placeholder}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={problem || undefined}
            aria-describedby={`${id}-hint`}
            className="font-mono md:text-[15px]"
          />
          <Button variant="outline" size="lg" onClick={() => setText(seconds(Date.now()))}>
            {t.now}
          </Button>
        </div>
        <p id={`${id}-hint`} aria-live="polite" className={cn("min-h-5 text-sm", problem ? "text-destructive" : "text-muted-foreground")}>
          {hint()}
        </p>
      </div>
      {shown && described && (
        <TimeTable kind={shown.kind} described={described} timeZone={timeZone} dimmed={problem} />
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <span className="text-muted-foreground">{t.current}</span>
        <span className="font-mono tabular-nums">{now === null ? "" : seconds(now)}</span>
        <CopyButton size="sm" value={now === null ? "" : seconds(now)} />
      </div>
    </div>
  );
}
