import { useEffect, useId, useMemo, useState } from "react";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { takeText } from "~/lib/handoff";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { countText } from "./logic";

function duration(seconds: number) {
  return seconds < 60 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}

export default function WordCounter({ lang }: { lang: Lang }) {
  const t = useMessages().tools["word-counter"].ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [text, setText] = useState("");
  const stats = useMemo(() => countText(text), [text]);

  useEffect(() => {
    const handed = takeText();
    if (handed) setText(handed);
  }, []);
  const number = (value: number) => value.toLocaleString(locale);
  const items = [
    { label: t.words, value: number(stats.words) },
    { label: t.characters, value: number(stats.characters) },
    { label: t.withoutSpaces, value: number(stats.charactersWithoutSpaces) },
    { label: t.sentences, value: number(stats.sentences) },
    { label: t.paragraphs, value: number(stats.paragraphs) },
    { label: t.reading, value: duration(stats.readingSeconds) },
  ];

  return (
    <div className="grid gap-6">
      <dl className="grid grid-cols-3 gap-x-6 gap-y-5 sm:grid-cols-6">
        {items.map((item) => (
          <div key={item.label}>
            <dt className="text-[13px] text-muted-foreground">{item.label}</dt>
            <dd className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums">{item.value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <label htmlFor={id} className="sr-only">
          {t.label}
        </label>
        <Textarea
          id={id}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t.placeholder}
          className="min-h-80 p-4 md:text-base"
        />
      </div>
    </div>
  );
}
