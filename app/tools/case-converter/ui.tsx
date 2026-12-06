import { Undo2Icon } from "lucide-react";
import { useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import type { Lang } from "~/lib/paths";
import { type CaseMode, caseModes, convertCase } from "./logic";

const texts: Record<Lang, { label: string; placeholder: string; undo: string; modes: Record<CaseMode, string> }> = {
  es: {
    label: "Texto",
    placeholder: "Escribe o pega tu texto",
    undo: "Deshacer",
    modes: { upper: "MAYÚSCULAS", lower: "minúsculas", sentence: "Tipo oración", words: "Cada Palabra" },
  },
  pt: {
    label: "Texto",
    placeholder: "Digite ou cole seu texto",
    undo: "Desfazer",
    modes: { upper: "MAIÚSCULAS", lower: "minúsculas", sentence: "Tipo frase", words: "Cada Palavra" },
  },
  en: {
    label: "Text",
    placeholder: "Type or paste your text",
    undo: "Undo",
    modes: { upper: "UPPERCASE", lower: "lowercase", sentence: "Sentence case", words: "Each Word" },
  },
};

export default function CaseConverter({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const [text, setText] = useState("");
  const [previous, setPrevious] = useState<string | null>(null);

  function apply(mode: CaseMode) {
    const next = convertCase(text, mode, lang);
    if (next === text) return;
    setPrevious(text);
    setText(next);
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
        }}
        placeholder={t.placeholder}
        className="min-h-64 p-4 md:text-base"
      />
      <div className="flex flex-wrap items-center gap-2">
        {caseModes.map((mode) => (
          <Button key={mode} variant="outline" disabled={!text} onClick={() => apply(mode)}>
            {t.modes[mode]}
          </Button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          {previous !== null && (
            <Button
              variant="ghost"
              onClick={() => {
                setText(previous);
                setPrevious(null);
              }}
            >
              <Undo2Icon />
              {t.undo}
            </Button>
          )}
          <CopyButton lang={lang} value={text} />
        </div>
      </div>
    </div>
  );
}
