import { cn } from "cn";
import { useEffect, useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { useSettledProblem } from "~/lib/settled-problem";
import { dayFirstIn, describeTime, localTimeZone, readTime, type Unit } from "./logic";

type Row = "seconds" | "milliseconds" | "local" | "utc" | "iso" | "rfc2822" | "relative";

const texts = {
  es: {
    label: "Timestamp o fecha",
    placeholder: "1765000000 o 2026-12-05 10:30",
    now: "Ahora",
    current: "Timestamp actual",
    readAs: {
      seconds: "Leído en segundos.",
      milliseconds: "Leído en milisegundos.",
      microseconds: "Leído en microsegundos.",
      nanoseconds: "Leído en nanosegundos.",
    },
    localDate: (zone: string) => `Fecha en tu hora local (${zone}).`,
    zonedDate: "Fecha con su propia zona horaria.",
    invalid: "No reconocemos ese valor. Escribe un timestamp como 1765000000 o una fecha como 2026-12-05 10:30.",
    range: "Esa fecha está demasiado lejos. Prueba con una más cercana.",
    rows: {
      seconds: "Segundos",
      milliseconds: "Milisegundos",
      local: "Hora local",
      utc: "UTC",
      iso: "ISO 8601",
      rfc2822: "RFC 2822",
      relative: "Relativo",
    },
  },
  pt: {
    label: "Timestamp ou data",
    placeholder: "1765000000 ou 2026-12-05 10:30",
    now: "Agora",
    current: "Timestamp atual",
    readAs: {
      seconds: "Lido em segundos.",
      milliseconds: "Lido em milissegundos.",
      microseconds: "Lido em microssegundos.",
      nanoseconds: "Lido em nanossegundos.",
    },
    localDate: (zone: string) => `Data no seu horário local (${zone}).`,
    zonedDate: "Data com o próprio fuso horário.",
    invalid: "Não reconhecemos esse valor. Digite um timestamp como 1765000000 ou uma data como 2026-12-05 10:30.",
    range: "Essa data está longe demais. Tente uma mais próxima.",
    rows: {
      seconds: "Segundos",
      milliseconds: "Milissegundos",
      local: "Horário local",
      utc: "UTC",
      iso: "ISO 8601",
      rfc2822: "RFC 2822",
      relative: "Relativo",
    },
  },
  en: {
    label: "Timestamp or date",
    placeholder: "1765000000 or 2026-12-05 10:30",
    now: "Now",
    current: "Current timestamp",
    readAs: {
      seconds: "Read as seconds.",
      milliseconds: "Read as milliseconds.",
      microseconds: "Read as microseconds.",
      nanoseconds: "Read as nanoseconds.",
    },
    localDate: (zone: string) => `Date in your local time (${zone}).`,
    zonedDate: "Date with its own time zone.",
    invalid: "We can't read that. Type a timestamp like 1765000000 or a date like 2026-12-05 10:30.",
    range: "That date is too far away. Try a closer one.",
    rows: {
      seconds: "Seconds",
      milliseconds: "Milliseconds",
      local: "Local time",
      utc: "UTC",
      iso: "ISO 8601",
      rfc2822: "RFC 2822",
      relative: "Relative",
    },
  },
};

const fromTimestamp: Row[] = ["local", "utc", "iso", "rfc2822", "relative", "seconds", "milliseconds"];
const fromDate: Row[] = ["seconds", "milliseconds", "local", "utc", "iso", "rfc2822", "relative"];
const machine = new Set<Row>(["seconds", "milliseconds", "iso", "rfc2822"]);

function useClock() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      timer = setTimeout(tick, 1000 - (current % 1000));
    };
    tick();
    return () => clearTimeout(timer);
  }, []);
  return now;
}

function seconds(ms: number) {
  return String(Math.floor(ms / 1000));
}

export default function TimestampConverter({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const now = useClock();
  const [text, setText] = useState("");
  const [timeZone, setTimeZone] = useState("UTC");
  const reading = readTime(text, { timeZone, dayFirst: dayFirstIn(locale) });
  const found = reading.kind === "timestamp" || reading.kind === "date" ? reading : null;
  const [kept, setKept] = useState(found);
  if (found && (found.ms !== kept?.ms || found.kind !== kept.kind)) setKept(found);
  const problem = useSettledProblem(reading.kind === "invalid" || reading.kind === "range", text);
  const shown = reading.kind === "empty" ? null : (found ?? kept);
  const described = shown ? describeTime(shown.ms, { timeZone, locale, now: now ?? shown.ms }) : null;

  useEffect(() => {
    setTimeZone(localTimeZone());
    setText(seconds(Date.now()));
  }, []);

  const hint =
    reading.kind === "timestamp"
      ? t.readAs[reading.unit satisfies Unit]
      : reading.kind === "date"
        ? reading.zoned
          ? t.zonedDate
          : t.localDate(timeZone)
        : problem && (reading.kind === "invalid" || reading.kind === "range")
          ? t[reading.kind]
          : "";

  const values: Record<Row, string> | null = described && {
    ...described,
    seconds: String(described.seconds),
    milliseconds: String(described.milliseconds),
  };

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
          {hint}
        </p>
      </div>
      {shown && described && values && (
        <dl className={cn("divide-y border-y transition-opacity duration-200", problem && "opacity-50")}>
          {(shown.kind === "date" ? fromDate : fromTimestamp).map((row) => (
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
                {row !== "relative" && <CopyButton lang={lang} size="sm" value={values[row]} />}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <span className="text-muted-foreground">{t.current}</span>
        <span className="font-mono tabular-nums">{now === null ? "" : seconds(now)}</span>
        <CopyButton lang={lang} size="sm" value={now === null ? "" : seconds(now)} />
      </div>
    </div>
  );
}
