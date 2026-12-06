import { useId, useMemo, useState } from "react";
import { Textarea } from "~/components/ui/textarea";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { countText } from "./logic";

const texts = {
  es: {
    label: "Texto",
    placeholder: "Escribe o pega tu texto",
    words: "Palabras",
    characters: "Caracteres",
    withoutSpaces: "Sin espacios",
    sentences: "Oraciones",
    paragraphs: "Párrafos",
    reading: "Lectura",
  },
  pt: {
    label: "Texto",
    placeholder: "Digite ou cole seu texto",
    words: "Palavras",
    characters: "Caracteres",
    withoutSpaces: "Sem espaços",
    sentences: "Frases",
    paragraphs: "Parágrafos",
    reading: "Leitura",
  },
  en: {
    label: "Text",
    placeholder: "Type or paste your text",
    words: "Words",
    characters: "Characters",
    withoutSpaces: "Without spaces",
    sentences: "Sentences",
    paragraphs: "Paragraphs",
    reading: "Reading",
  },
};

function duration(seconds: number) {
  return seconds < 60 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}

export default function WordCounter({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [text, setText] = useState("");
  const stats = useMemo(() => countText(text), [text]);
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
