import { PlusIcon, XIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import type { Lang } from "~/lib/paths";
import { decodeUrl, encodeUrl, joinUrl, type Param, readQuery, splitUrl, type UrlParts, writeQuery } from "./logic";

type Mode = "encode" | "decode" | "parts";

const modes: Mode[] = ["encode", "decode", "parts"];
const mono = "font-mono text-[13px] leading-relaxed break-all md:text-[13px]";

const texts = {
  es: {
    mode: "Acción",
    modes: { encode: "Codificar", decode: "Decodificar", parts: "Ver partes" },
    label: { encode: "Texto", decode: "Texto codificado", parts: "URL" },
    placeholder: { encode: "Escribe o pega el texto", decode: "Pega la URL o el texto con %", parts: "Pega una URL" },
    full: "Es una URL completa",
    plus: "Leer + como espacio",
    result: "Resultado",
    parts: { scheme: "Protocolo", user: "Usuario", host: "Servidor", port: "Puerto", path: "Ruta", fragment: "Fragmento" },
    params: "Parámetros",
    name: "Nombre",
    value: "Valor",
    add: "Agregar parámetro",
    remove: (name: string) => (name ? `Quitar ${name}` : "Quitar parámetro"),
    copyUrl: "Copiar URL",
  },
  pt: {
    mode: "Ação",
    modes: { encode: "Codificar", decode: "Decodificar", parts: "Ver partes" },
    label: { encode: "Texto", decode: "Texto codificado", parts: "URL" },
    placeholder: { encode: "Digite ou cole o texto", decode: "Cole a URL ou o texto com %", parts: "Cole uma URL" },
    full: "É uma URL completa",
    plus: "Ler + como espaço",
    result: "Resultado",
    parts: { scheme: "Protocolo", user: "Usuário", host: "Servidor", port: "Porta", path: "Caminho", fragment: "Fragmento" },
    params: "Parâmetros",
    name: "Nome",
    value: "Valor",
    add: "Adicionar parâmetro",
    remove: (name: string) => (name ? `Remover ${name}` : "Remover parâmetro"),
    copyUrl: "Copiar URL",
  },
  en: {
    mode: "Action",
    modes: { encode: "Encode", decode: "Decode", parts: "Parse" },
    label: { encode: "Text", decode: "Encoded text", parts: "URL" },
    placeholder: { encode: "Type or paste the text", decode: "Paste the URL or the text with %", parts: "Paste a URL" },
    full: "It's a full URL",
    plus: "Read + as a space",
    result: "Result",
    parts: { scheme: "Scheme", user: "User", host: "Host", port: "Port", path: "Path", fragment: "Fragment" },
    params: "Parameters",
    name: "Name",
    value: "Value",
    add: "Add parameter",
    remove: (name: string) => (name ? `Remove ${name}` : "Remove parameter"),
    copyUrl: "Copy URL",
  },
};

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

function Parts({
  lang,
  text,
  onChange,
}: {
  lang: Lang;
  text: string;
  onChange: (text: string) => void;
}) {
  const t = texts[lang];
  const id = useId();
  const parts = useMemo(() => splitUrl(text), [text]);
  const [edited, setEdited] = useState<{ text: string; params: Param[] } | null>(null);
  const params = edited && edited.text === text ? edited.params : readQuery(parts.query ?? "");

  function edit(next: Param[]) {
    const rebuilt = joinUrl(parts, writeQuery(next));
    setEdited({ text: rebuilt, params: next });
    onChange(rebuilt);
  }

  function update(index: number, change: Partial<Param>) {
    edit(params.map((param, at) => (at === index ? { name: param.name, value: param.value, ...change } : param)));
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
            {params.map((param, index) => (
              <li key={index} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-2">
                <Input
                  aria-label={t.name}
                  placeholder={t.name}
                  value={param.name}
                  onChange={(event) => update(index, { name: event.target.value })}
                  spellCheck={false}
                  autoComplete="off"
                  className={mono}
                />
                <Input
                  aria-label={param.name ? `${t.value}: ${param.name}` : t.value}
                  placeholder={t.value}
                  value={param.value}
                  onChange={(event) => update(index, { value: event.target.value })}
                  spellCheck={false}
                  autoComplete="off"
                  className={mono}
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t.remove(param.name)}
                  onClick={() => edit(params.filter((_, at) => at !== index))}
                >
                  <XIcon />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" onClick={() => edit([...params, { name: "", value: "" }])}>
            <PlusIcon />
            {t.add}
          </Button>
          <CopyButton lang={lang} value={text.trim()} label={t.copyUrl} />
        </div>
      </div>
    </div>
  );
}

export default function UrlEncoder({ lang }: { lang: Lang }) {
  const t = texts[lang];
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
        ? text.trim() && <Parts lang={lang} text={text} onChange={setText} />
        : text && (
            <div className="grid gap-3">
              <div className="flex justify-end">
                <CopyButton lang={lang} value={result} />
              </div>
              <Textarea readOnly aria-label={t.result} value={result} spellCheck={false} className={`max-h-80 min-h-16 p-4 ${mono}`} />
            </div>
          )}
    </div>
  );
}
