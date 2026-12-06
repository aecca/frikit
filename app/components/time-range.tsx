import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";
import { useId, useState } from "react";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { type Edge, limitSpan, type Span, step } from "~/lib/media/timeline";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { formatTime, parseTime } from "~/lib/time";

const texts = {
  es: { start: "Inicio", end: "Fin", length: "Duración" },
  pt: { start: "Início", end: "Fim", length: "Duração" },
  en: { start: "Start", end: "End", length: "Length" },
} satisfies Record<Lang, Record<string, string>>;

export function TimeField({
  id,
  label,
  value,
  locale,
  onCommit,
}: {
  id?: string;
  label: string;
  value: number;
  locale: string;
  onCommit: (seconds: number) => void;
}) {
  const ownId = useId();
  const fieldId = id ?? ownId;
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const seconds = parseTime(draft);
    setDraft(null);
    if (seconds !== null) onCommit(seconds);
  };
  return (
    <div className="grid gap-2">
      <Label htmlFor={fieldId}>{label}</Label>
      <Input
        id={fieldId}
        inputMode="decimal"
        autoComplete="off"
        value={draft ?? formatTime(value, locale, 1)}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
          if (event.key === "Escape") setDraft(null);
        }}
        className="h-10 w-28 tabular-nums md:text-base"
      />
    </div>
  );
}

export function TimeRange({
  lang,
  duration,
  value,
  onChange,
  minLength = step,
  maxLength,
}: {
  lang: Lang;
  duration: number;
  value: Span;
  onChange: (value: Span) => void;
  minLength?: number;
  maxLength?: number;
}) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const [start, end] = value;

  const update = (next: Span, moved: Edge) => onChange(limitSpan(next, duration, maxLength, moved, minLength));

  return (
    <div className="grid gap-5">
      <Slider
        value={[start, end]}
        min={0}
        max={duration}
        step={step}
        minStepsBetweenThumbs={Math.max(1, Math.round(minLength / step))}
        format={(seconds) => formatTime(seconds, locale, 1)}
        locale={locale}
        onValueChange={(next) => {
          if (!Array.isArray(next)) return;
          const moved = next[0] !== start ? 0 : 1;
          update([next[0], next[1]], moved);
        }}
        className="w-full"
      >
        <SliderControl className="relative flex h-6 w-full touch-none items-center select-none">
          <SliderTrack className="relative h-1 w-full grow overflow-hidden rounded-full bg-muted select-none">
            <SliderIndicator className="h-full bg-primary select-none" />
          </SliderTrack>
          {[t.start, t.end].map((label, index) => (
            <SliderThumb
              key={label}
              index={index}
              aria-label={label}
              className="relative block size-4 shrink-0 rounded-full border border-ring bg-white ring-ring/20 transition-[color,box-shadow] select-none after:absolute after:-inset-3 hover:ring-3 focus-visible:ring-3 focus-visible:outline-hidden active:ring-3"
            />
          ))}
        </SliderControl>
      </Slider>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <TimeField id={`${id}-start`} label={t.start} value={start} locale={locale} onCommit={(seconds) => update([seconds, end], 0)} />
        <TimeField id={`${id}-end`} label={t.end} value={end} locale={locale} onCommit={(seconds) => update([start, seconds], 1)} />
        <p className="pb-2.5 text-sm text-muted-foreground tabular-nums">
          {t.length}: {formatTime(end - start, locale, 1)}
        </p>
      </div>
    </div>
  );
}
