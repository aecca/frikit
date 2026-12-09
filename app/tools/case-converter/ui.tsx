import { useEffect, useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { Undo2Icon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { takeText } from "~/lib/handoff";
import type { Lang } from "~/lib/paths";
import { type CaseMode, caseModes, convertCase } from "./logic";

export default function CaseConverter({ lang }: { lang: Lang }) {
  const t = useMessages().tools["case-converter"].ui;
  const id = useId();
  const [text, setText] = useState("");
  const [previous, setPrevious] = useState<string | null>(null);

  useEffect(() => {
    const handed = takeText();
    if (handed) setText(handed);
  }, []);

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
          <CopyButton value={text} />
        </div>
      </div>
    </div>
  );
}
