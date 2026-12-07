import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { PlusIcon, XIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { decodeUrl, encodeUrl, joinUrl, type Param, readQuery, splitUrl, type UrlParts, writeQuery } from "./logic";

type Mode = "encode" | "decode" | "parts";

type Row = Param & { id: string };

const modes: Mode[] = ["encode", "decode", "parts"];
const mono = "font-mono text-[13px] leading-relaxed break-all md:text-[13px]";

function partList(parts: UrlParts) {
  return [
    ["scheme", parts.scheme],
    ["user", parts.user && decodeUrl(parts.user, false)],
    ["host", parts.host],
    ["port", parts.port],
    ["path", parts.path && decodeUrl(parts.path, false)],
    ["fragment", parts.fragment && decodeUrl(parts.fragment, false)],
  ] as const;
}

function Parts({ text, onChange }: { text: string; onChange: (text: string) => void }) {
  const t = useMessages().tools["url-encoder"].ui;
  const id = useId();
  const parts = useMemo(() => splitUrl(text), [text]);
  const [edited, setEdited] = useState<{ text: string; params: Row[] } | null>(null);
  const params =
    edited && edited.text === text
      ? edited.params
      : readQuery(parts.query ?? "").map((param, index) => ({ ...param, id: String(index) }));

  function edit(next: Row[]) {
    const rebuilt = joinUrl(parts, writeQuery(next));
    setEdited({ text: rebuilt, params: next });
    onChange(rebuilt);
  }

  function update(id: string, change: Partial<Param>) {
    edit(params.map((param) => (param.id === id ? { id, name: param.name, value: param.value, ...change } : param)));
  }

  const shown = partList(parts).filter(([, value]) => value);

  return (
    <div className="grid gap-6">
      {shown.length > 0 && (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2">
          {shown.map(([key, value]) => (
            <div key={key} className="col-span-2 grid grid-cols-subgrid items-baseline">
              <dt className="text-muted-foreground">{t.parts[key]}</dt>
              <dd className={mono}>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="grid gap-3">
        <h2 id={`${id}-params`} className="font-medium">
          {t.params}
        </h2>
        {params.length > 0 && (
          <ul aria-labelledby={`${id}-params`} className="grid gap-2">
            {params.map((param) => (
              <li key={param.id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-2">
                <Input
                  aria-label={t.name}
                  placeholder={t.name}
                  value={param.name}
                  onChange={(event) => update(param.id, { name: event.target.value })}
                  spellCheck={false}
                  autoComplete="off"
                  className={mono}
                />
                <Input
                  aria-label={param.name ? `${t.value}: ${param.name}` : t.value}
                  placeholder={t.value}
                  value={param.value}
                  onChange={(event) => update(param.id, { value: event.target.value })}
                  spellCheck={false}
                  autoComplete="off"
                  className={mono}
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.remove(param.name)}
                  onClick={() => edit(params.filter((other) => other.id !== param.id))}
                >
                  <XIcon />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" onClick={() => edit([...params, { id: crypto.randomUUID(), name: "", value: "" }])}>
            <PlusIcon />
            {t.add}
          </Button>
          <CopyButton value={text.trim()} label={t.copyUrl} />
        </div>
      </div>
    </div>
  );
}

export default function UrlEncoder() {
  const t = useMessages().tools["url-encoder"].ui;
  const id = useId();
  const [mode, setMode] = useState<Mode>("encode");
  const [text, setText] = useState("");
  const [full, setFull] = useState(false);
  const [plus, setPlus] = useState(true);
  const result = useMemo(() => {
    if (mode === "encode") return encodeUrl(text, full);
    if (mode === "decode") return decodeUrl(text, plus);
    return "";
  }, [mode, text, full, plus]);

  return (
    <div className="grid gap-4">
      <div className="flex min-h-9 flex-wrap items-center gap-x-6 gap-y-3">
        <SegmentedControl
          aria-label={t.mode}
          value={mode}
          onValueChange={setMode}
          options={modes.map((value) => ({ value, label: t.modes[value] }))}
        />
        {mode === "encode" && (
          <Label className="flex w-fit items-center gap-2 font-normal">
            <Checkbox checked={full} onCheckedChange={(checked) => setFull(checked === true)} />
            {t.full}
          </Label>
        )}
        {mode === "decode" && text.includes("+") && (
          <Label className="flex w-fit items-center gap-2 font-normal">
            <Checkbox checked={plus} onCheckedChange={(checked) => setPlus(checked === true)} />
            {t.plus}
          </Label>
        )}
      </div>
      <div>
        <label htmlFor={id} className="sr-only">
          {t.label[mode]}
        </label>
        <Textarea
          id={id}
          value={text}
          onChange={(event) => setText(mode === "parts" ? event.target.value.replace(/[\r\n]+/g, "") : event.target.value)}
          placeholder={t.placeholder[mode]}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          className={`max-h-80 min-h-24 p-4 ${mono}`}
        />
      </div>
      {mode === "parts"
        ? text.trim() && <Parts text={text} onChange={setText} />
        : text && (
            <div className="grid gap-3">
              <div className="flex justify-end">
                <CopyButton value={result} />
              </div>
              <Textarea readOnly aria-label={t.result} value={result} spellCheck={false} className={`max-h-80 min-h-16 p-4 ${mono}`} />
            </div>
          )}
    </div>
  );
}
