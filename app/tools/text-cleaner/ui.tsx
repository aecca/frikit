import { Undo2Icon } from "lucide-react";
import { useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type CleanCounts, type CleanOption, cleanOptions, cleanText, defaultCleanOptions } from "./logic";

type Removed = Exclude<CleanOption, "brokenLines">;

const removedOrder: Removed[] = ["spaces", "emptyLines", "lineBreaks", "accents", "emojis"];

function list(items: string[], and: string) {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}` : items.join("");
}

const texts = {
  es: {
    label: "Texto",
    placeholder: "Escribe o pega tu texto",
    what: "Qué limpiar",
    options: {
      spaces: "Espacios de más",
      emptyLines: "Líneas vacías de más",
      brokenLines: "Líneas cortadas",
      lineBreaks: "Todos los saltos de línea",
      accents: "Tildes",
      emojis: "Emojis",
    },
    clean: "Limpiar",
    undo: "Deshacer",
    nothing: "No había nada que limpiar.",
    summary: (counts: CleanCounts, number: (value: number) => string) => {
      const units: Record<Removed, [string, string]> = {
        spaces: ["espacio", "espacios"],
        emptyLines: ["línea vacía", "líneas vacías"],
        lineBreaks: ["salto de línea", "saltos de línea"],
        accents: ["tilde", "tildes"],
        emojis: ["emoji", "emojis"],
      };
      const removed = removedOrder.filter((option) => counts[option] > 0);
      const items = removed.map((option) => `${number(counts[option])} ${units[option][counts[option] === 1 ? 0 : 1]}`);
      const joined = counts.brokenLines;
      const joinedText =
        joined === 1 ? "se unió 1 línea cortada" : `se unieron ${number(joined)} líneas cortadas`;
      if (items.length === 0) return `${joinedText.charAt(0).toUpperCase()}${joinedText.slice(1)}.`;
      const single = items.length === 1 && counts[removed[0]] === 1;
      const sentence = `${single ? "Se quitó" : "Se quitaron"} ${list(items, "y")}`;
      if (joined === 0) return `${sentence}.`;
      return `${sentence}${items.length > 1 ? ", y" : " y"} ${joinedText}.`;
    },
  },
  pt: {
    label: "Texto",
    placeholder: "Digite ou cole seu texto",
    what: "O que limpar",
    options: {
      spaces: "Espaços a mais",
      emptyLines: "Linhas vazias a mais",
      brokenLines: "Linhas cortadas",
      lineBreaks: "Todas as quebras de linha",
      accents: "Acentos",
      emojis: "Emojis",
    },
    clean: "Limpar",
    undo: "Desfazer",
    nothing: "Não havia nada para limpar.",
    summary: (counts: CleanCounts, number: (value: number) => string) => {
      const units: Record<Removed, [string, string, "m" | "f"]> = {
        spaces: ["espaço", "espaços", "m"],
        emptyLines: ["linha vazia", "linhas vazias", "f"],
        lineBreaks: ["quebra de linha", "quebras de linha", "f"],
        accents: ["acento", "acentos", "m"],
        emojis: ["emoji", "emojis", "m"],
      };
      const removed = removedOrder.filter((option) => counts[option] > 0);
      const items = removed.map((option) => `${number(counts[option])} ${units[option][counts[option] === 1 ? 0 : 1]}`);
      const joined = counts.brokenLines;
      if (items.length === 0) {
        return joined === 1 ? "Foi unida 1 linha cortada." : `Foram unidas ${number(joined)} linhas cortadas.`;
      }
      const single = items.length === 1 && counts[removed[0]] === 1;
      const masculine = removed.some((option) => units[option][2] === "m");
      const verb = single ? (masculine ? "Foi removido" : "Foi removida") : masculine ? "Foram removidos" : "Foram removidas";
      const sentence = `${verb} ${list(items, "e")}`;
      if (joined === 0) return `${sentence}.`;
      const joinedText =
        joined === 1 ? "1 linha cortada foi unida" : `${number(joined)} linhas cortadas foram unidas`;
      return `${sentence}${items.length > 1 ? ", e" : " e"} ${joinedText}.`;
    },
  },
  en: {
    label: "Text",
    placeholder: "Type or paste your text",
    what: "What to clean up",
    options: {
      spaces: "Extra spaces",
      emptyLines: "Extra empty lines",
      brokenLines: "Broken lines",
      lineBreaks: "All line breaks",
      accents: "Accents",
      emojis: "Emojis",
    },
    clean: "Clean up",
    undo: "Undo",
    nothing: "There was nothing to clean up.",
    summary: (counts: CleanCounts, number: (value: number) => string) => {
      const units: Record<Removed, [string, string]> = {
        spaces: ["space", "spaces"],
        emptyLines: ["empty line", "empty lines"],
        lineBreaks: ["line break", "line breaks"],
        accents: ["accent", "accents"],
        emojis: ["emoji", "emojis"],
      };
      const removed = removedOrder.filter((option) => counts[option] > 0);
      const items = removed.map((option) => `${number(counts[option])} ${units[option][counts[option] === 1 ? 0 : 1]}`);
      const joined = counts.brokenLines;
      const joinedText = joined === 1 ? "1 broken line" : `${number(joined)} broken lines`;
      if (items.length === 0) return `Joined ${joinedText}.`;
      const sentence = `Removed ${list(items, "and")}`;
      if (joined === 0) return `${sentence}.`;
      return `${sentence}${items.length > 1 ? ", and" : " and"} joined ${joinedText}.`;
    },
  },
};

function changed(counts: CleanCounts) {
  return cleanOptions.some((option) => counts[option] > 0);
}

export default function TextCleaner({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const [text, setText] = useState("");
  const [previous, setPrevious] = useState<string | null>(null);
  const [options, setOptions] = useState(defaultCleanOptions);
  const [counts, setCounts] = useState<CleanCounts | null>(null);

  function clean() {
    const result = cleanText(text, options);
    setCounts(result.counts);
    if (result.text === text) return;
    setPrevious(text);
    setText(result.text);
  }

  return (
    <div className="grid gap-4">
      <label htmlFor={id} className="sr-only">
        {t.label}
      </label>
      <Textarea
        id={id}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setPrevious(null);
          setCounts(null);
        }}
        placeholder={t.placeholder}
        className="min-h-64 p-4 md:text-base"
      />
      <fieldset className="min-w-0">
        <legend className="sr-only">{t.what}</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          {cleanOptions.map((option) => (
            <Label key={option} className="flex w-fit items-center gap-2 font-normal">
              <Checkbox
                checked={options[option]}
                onCheckedChange={(checked) => {
                  setOptions({ ...options, [option]: checked === true });
                  setCounts(null);
                }}
              />
              {t.options[option]}
            </Label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={!text} onClick={clean}>
          {t.clean}
        </Button>
        <div className="ml-auto flex items-center gap-2">
          {previous !== null && (
            <Button
              variant="ghost"
              onClick={() => {
                setText(previous);
                setPrevious(null);
                setCounts(null);
              }}
            >
              <Undo2Icon />
              {t.undo}
            </Button>
          )}
          <CopyButton lang={lang} value={text} />
        </div>
      </div>
      <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
        {counts && (changed(counts) ? t.summary(counts, (value) => formatNumber(value, locale)) : t.nothing)}
      </p>
    </div>
  );
}
