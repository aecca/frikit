import { cn } from "cn";
import { type ClipboardEvent, useEffect, useId, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { OpenFile } from "~/components/open-file";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { Textarea } from "~/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { formatBytes } from "~/lib/files";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { useSettledProblem } from "~/lib/settled-problem";
import {
  captureNames,
  compile,
  type Flag,
  flagOptions,
  highlight,
  type Job,
  matchLimit,
  type Outcome,
  type Problem,
  readLiteral,
  sortFlags,
  timeLimit,
} from "./logic";
import { createRunner, type Runner, RegexTimeout } from "./runner";

type View = "matches" | "replace";

type Result = { job: Job; outcome: Outcome | null };

const tableLimit = 500;

const fileLimit = 2 * 1024 * 1024;

const accept =
  ".txt,.log,.csv,.tsv,.json,.md,.xml,.html,.htm,.yaml,.yml,.ini,.sql,.js,.ts,.css,text/*,application/json,application/xml";

type FileProblem = "tooBig" | "notText" | "unreadable";

const texts = {
  es: {
    pattern: "Expresión regular",
    flags: "Opciones",
    flagNames: { g: "global", i: "ignorar mayúsculas", m: "multilínea", s: "punto con saltos", u: "unicode", y: "fija" },
    text: "Texto de prueba",
    textPlaceholder: "Escribe o pega el texto donde buscar",
    files: {
      tooBig: (size: string) => `Ese archivo es muy grande para probarlo aquí. Usa uno de hasta ${size}.`,
      notText: () => "Elige un archivo de texto.",
      unreadable: () => "No se pudo abrir ese archivo.",
    } satisfies Record<FileProblem, (size: string) => string>,
    views: { matches: "Coincidencias", replace: "Reemplazar" },
    count: (count: number, shown: string) =>
      count === 0 ? "Sin coincidencias" : count === 1 ? "1 coincidencia" : `${shown} coincidencias`,
    limited: (shown: string) => `Más de ${shown} coincidencias. Se marcan las primeras ${shown}.`,
    tableLimited: (shown: string) => `La tabla muestra las primeras ${shown}.`,
    working: "Buscando…",
    stopped: (seconds: string) =>
      `La búsqueda tardó más de ${seconds} segundos y se detuvo. Suele pasar con repeticiones anidadas como (a+)+. Simplifica la expresión.`,
    number: "N.º",
    match: "Coincidencia",
    position: "Posición",
    empty: "(vacía)",
    replacement: "Reemplazar con",
    replacementHint: "Usa $1, $2 o $<nombre> para insertar lo que encontró cada grupo.",
    result: "Resultado",
    problems: {
      unterminatedGroup: "Falta cerrar un paréntesis «)».",
      unmatchedParenthesis: "Sobra un paréntesis «)» que nunca se abrió.",
      unterminatedClass: "Falta cerrar un corchete «]».",
      nothingToRepeat: "Hay un *, + o ? sin nada antes que repetir.",
      loneBrace: "Hay una llave «{» o «}» suelta. Si es literal, escríbela como \\{.",
      quantifierOrder: "En {n,m}, el primer número no puede ser mayor que el segundo.",
      classRangeOrder: "Un rango entre corchetes está al revés, como [z-a].",
      invalidGroup: "Hay un grupo que empieza con «(?» y no es válido.",
      groupName: "El nombre de un grupo no es válido. Usa letras, números y _, empezando con una letra.",
      duplicateName: "Dos grupos tienen el mismo nombre.",
      namedReference: "Un \\k<nombre> apunta a un grupo que no existe.",
      escape: "Hay un escape con \\ que no es válido con la opción unicode.",
      trailingBackslash: "La expresión termina en una \\ suelta.",
      tooLarge: "La expresión es demasiado grande.",
      other: "La expresión no es válida. Revísala.",
    } satisfies Record<Problem, string>,
  },
  pt: {
    pattern: "Expressão regular",
    flags: "Opções",
    flagNames: { g: "global", i: "ignorar maiúsculas", m: "multilinha", s: "ponto com quebras", u: "unicode", y: "fixa" },
    text: "Texto de teste",
    textPlaceholder: "Digite ou cole o texto onde buscar",
    files: {
      tooBig: (size: string) => `Esse arquivo é grande demais para testar aqui. Use um de até ${size}.`,
      notText: () => "Escolha um arquivo de texto.",
      unreadable: () => "Não foi possível abrir esse arquivo.",
    } satisfies Record<FileProblem, (size: string) => string>,
    views: { matches: "Ocorrências", replace: "Substituir" },
    count: (count: number, shown: string) =>
      count === 0 ? "Nenhuma ocorrência" : count === 1 ? "1 ocorrência" : `${shown} ocorrências`,
    limited: (shown: string) => `Mais de ${shown} ocorrências. As primeiras ${shown} estão marcadas.`,
    tableLimited: (shown: string) => `A tabela mostra as primeiras ${shown}.`,
    working: "Buscando…",
    stopped: (seconds: string) =>
      `A busca demorou mais de ${seconds} segundos e foi interrompida. Isso costuma acontecer com repetições aninhadas como (a+)+. Simplifique a expressão.`,
    number: "N.º",
    match: "Ocorrência",
    position: "Posição",
    empty: "(vazia)",
    replacement: "Substituir por",
    replacementHint: "Use $1, $2 ou $<nome> para inserir o que cada grupo encontrou.",
    result: "Resultado",
    problems: {
      unterminatedGroup: "Falta fechar um parêntese «)».",
      unmatchedParenthesis: "Sobra um parêntese «)» que nunca foi aberto.",
      unterminatedClass: "Falta fechar um colchete «]».",
      nothingToRepeat: "Há um *, + ou ? sem nada antes para repetir.",
      loneBrace: "Há uma chave «{» ou «}» solta. Se for literal, escreva \\{.",
      quantifierOrder: "Em {n,m}, o primeiro número não pode ser maior que o segundo.",
      classRangeOrder: "Um intervalo entre colchetes está invertido, como [z-a].",
      invalidGroup: "Há um grupo que começa com «(?» e não é válido.",
      groupName: "O nome de um grupo não é válido. Use letras, números e _, começando com uma letra.",
      duplicateName: "Dois grupos têm o mesmo nome.",
      namedReference: "Um \\k<nome> aponta para um grupo que não existe.",
      escape: "Há um escape com \\ que não é válido com a opção unicode.",
      trailingBackslash: "A expressão termina com uma \\ solta.",
      tooLarge: "A expressão é grande demais.",
      other: "A expressão não é válida. Revise-a.",
    } satisfies Record<Problem, string>,
  },
  en: {
    pattern: "Regular expression",
    flags: "Flags",
    flagNames: { g: "global", i: "ignore case", m: "multiline", s: "dot all", u: "unicode", y: "sticky" },
    text: "Test text",
    textPlaceholder: "Type or paste the text to search",
    files: {
      tooBig: (size: string) => `That file is too big to test here. Use one up to ${size}.`,
      notText: () => "Choose a text file.",
      unreadable: () => "That file couldn't be opened.",
    } satisfies Record<FileProblem, (size: string) => string>,
    views: { matches: "Matches", replace: "Replace" },
    count: (count: number, shown: string) => (count === 0 ? "No matches" : count === 1 ? "1 match" : `${shown} matches`),
    limited: (shown: string) => `More than ${shown} matches. The first ${shown} are marked.`,
    tableLimited: (shown: string) => `The table shows the first ${shown}.`,
    working: "Searching…",
    stopped: (seconds: string) =>
      `The search took more than ${seconds} seconds and was stopped. This usually comes from nested repetition like (a+)+. Simplify the expression.`,
    number: "No.",
    match: "Match",
    position: "Index",
    empty: "(empty)",
    replacement: "Replace with",
    replacementHint: "Use $1, $2 or $<name> to insert what each group found.",
    result: "Result",
    problems: {
      unterminatedGroup: "A parenthesis «)» is missing.",
      unmatchedParenthesis: "There's a «)» that was never opened.",
      unterminatedClass: "A bracket «]» is missing.",
      nothingToRepeat: "There's a *, + or ? with nothing before it to repeat.",
      loneBrace: "There's a lone «{» or «}». If it's literal, write it as \\{.",
      quantifierOrder: "In {n,m}, the first number can't be larger than the second.",
      classRangeOrder: "A range in brackets is backwards, like [z-a].",
      invalidGroup: "A group starting with «(?» isn't valid.",
      groupName: "A group name isn't valid. Use letters, digits and _, starting with a letter.",
      duplicateName: "Two groups have the same name.",
      namedReference: "A \\k<name> points to a group that doesn't exist.",
      escape: "A \\ escape isn't valid with the unicode flag.",
      trailingBackslash: "The expression ends with a lone \\.",
      tooLarge: "The expression is too large.",
      other: "The expression isn't valid. Check it.",
    } satisfies Record<Problem, string>,
  },
};

const views: View[] = ["matches", "replace"];

const layer = "col-start-1 row-start-1 min-h-40 px-4 py-3 font-mono text-[14px] leading-relaxed whitespace-pre-wrap break-words [tab-size:4]";

function isFlag(value: string): value is Flag {
  return flagOptions.some((flag) => flag === value);
}

function sameJob(first: Job, second: Job) {
  return (
    first.pattern === second.pattern &&
    first.flags === second.flags &&
    first.text === second.text &&
    first.replacement === second.replacement
  );
}

function useSearch(job: Job | null) {
  const runner = useRef<Runner | null>(null);
  const [last, setLast] = useState<Result | null>(null);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const created = createRunner();
    runner.current = created;
    return () => created.close();
  }, []);

  useEffect(() => {
    if (!job || !runner.current) return;
    let active = true;
    const slowTimer = setTimeout(() => setSlow(true), 300);
    runner.current
      .run(job)
      .then(
        (outcome) => active && setLast({ job, outcome }),
        (error: unknown) => active && error instanceof RegexTimeout && setLast({ job, outcome: null }),
      )
      .finally(() => {
        clearTimeout(slowTimer);
        if (active) setSlow(false);
      });
    return () => {
      active = false;
      clearTimeout(slowTimer);
      setSlow(false);
    };
  }, [job?.pattern, job?.flags, job?.text, job?.replacement]);

  const current = job && last && sameJob(last.job, job) ? last : null;
  return { current, last, slow };
}

function TestText({
  id,
  value,
  onChange,
  placeholder,
  marks,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  marks: Outcome["matches"];
}) {
  return (
    <div className="grid rounded-lg border border-input bg-card transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20">
      <div aria-hidden="true" className={cn(layer, "pointer-events-none text-transparent select-none")}>
        {highlight(value, marks).map((piece, index) =>
          piece.match === null ? (
            piece.text
          ) : (
            <mark key={index} className={cn("rounded-[3px] text-transparent", piece.match % 2 ? "bg-success/35" : "bg-success/20")}>
              {piece.text}
            </mark>
          ),
        )}
        {"\u200b"}
      </div>
      <Textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        className={cn(
          layer,
          "resize-none overflow-hidden rounded-none border-0 bg-transparent field-sizing-fixed focus-visible:ring-0 md:text-[14px]",
        )}
      />
    </div>
  );
}

function Cell({ value, empty }: { value: string | null; empty: string }) {
  if (value === null) return <span className="text-muted-foreground/60">—</span>;
  if (value === "") return <span className="font-sans text-muted-foreground">{empty}</span>;
  return (
    <span className="block max-w-64 truncate" title={value}>
      {value}
    </span>
  );
}

export default function RegexTester({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const [pattern, setPattern] = useState("");
  const [flags, setFlags] = useState("g");
  const [text, setText] = useState("");
  const [view, setView] = useState<View>("matches");
  const [replacement, setReplacement] = useState("");
  const [fileProblem, setFileProblem] = useState<FileProblem | null>(null);
  const compiled = pattern ? compile(pattern, flags) : null;
  const problem = compiled && "problem" in compiled ? compiled.problem : null;
  const job: Job | null =
    compiled && !problem && text ? { pattern, flags, text, replacement: view === "replace" ? replacement : null } : null;
  const { current, last, slow } = useSearch(job);
  const settledProblem = useSettledProblem(problem !== null, pattern);
  const stopped = current !== null && current.outcome === null;
  const shown = pattern && text && !stopped ? (last?.outcome ?? null) : null;
  const names = last ? captureNames(last.job.pattern) : [];
  const number = (value: number) => formatNumber(value, locale);

  function changeText(next: string) {
    setText(next);
    setFileProblem(null);
  }

  async function openFile(file: File) {
    if (file.size > fileLimit) {
      setFileProblem("tooBig");
      return;
    }
    const content = await file.text().catch(() => null);
    if (content === null) {
      setFileProblem("unreadable");
      return;
    }
    changeText(content.replace(/\r\n?/g, "\n"));
  }

  function pastePattern(event: ClipboardEvent<HTMLInputElement>) {
    const field = event.currentTarget;
    if (field.selectionStart !== 0 || field.selectionEnd !== field.value.length) return;
    const literal = readLiteral(event.clipboardData.getData("text"));
    if (!literal || ![...literal.flags].every(isFlag)) return;
    event.preventDefault();
    setPattern(literal.pattern);
    setFlags(literal.flags);
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <Label htmlFor={`${id}-pattern`}>{t.pattern}</Label>
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-base text-muted-foreground md:text-[15px]"
          >
            /
          </span>
          <Input
            id={`${id}-pattern`}
            value={pattern}
            onChange={(event) => setPattern(event.target.value)}
            onPaste={pastePattern}
            placeholder={String.raw`\d+`}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={settledProblem || undefined}
            aria-describedby={`${id}-problem`}
            className="pr-20 pl-6 font-mono md:text-[15px]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-3 flex items-center font-mono text-base text-muted-foreground md:text-[15px]"
          >
            /{flags}
          </span>
        </div>
        <ToggleGroup
          multiple
          variant="outline"
          size="sm"
          spacing={1.5}
          aria-label={t.flags}
          value={[...flags]}
          onValueChange={(next) => setFlags(sortFlags(next))}
          className="flex-wrap"
        >
          {flagOptions.map((flag) => (
            <ToggleGroupItem key={flag} value={flag} className="gap-1.5">
              <span className="font-mono">{flag}</span>
              <span className="font-normal">{t.flagNames[flag]}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p id={`${id}-problem`} aria-live="polite" className="text-sm text-destructive empty:hidden">
          {settledProblem && problem ? t.problems[problem] : ""}
        </p>
      </div>
      <div className="grid gap-2">
        <div className="flex items-end justify-between gap-4">
          <Label htmlFor={`${id}-text`}>{t.text}</Label>
          <OpenFile lang={lang} accept={accept} onFile={openFile} onReject={() => setFileProblem("notText")} />
        </div>
        <TestText
          id={`${id}-text`}
          value={text}
          onChange={changeText}
          placeholder={t.textPlaceholder}
          marks={shown?.matches ?? []}
        />
        <p
          aria-live="polite"
          className={cn(
            "min-h-5 text-sm transition-opacity duration-200",
            stopped || fileProblem ? "text-destructive" : "text-muted-foreground",
            settledProblem && "opacity-50",
          )}
        >
          {fileProblem
            ? t.files[fileProblem](formatBytes(fileLimit, locale))
            : !pattern || !text
            ? ""
            : stopped
              ? t.stopped(number(timeLimit / 1000))
              : slow && !current
                ? t.working
                : shown
                  ? shown.limited
                    ? t.limited(number(matchLimit))
                    : t.count(shown.matches.length, number(shown.matches.length))
                  : ""}
        </p>
      </div>
      {shown && (
        <Tabs
          className={cn("transition-opacity duration-200", settledProblem && "opacity-50")}
          value={view} onValueChange={(value) => setView(views.find((option) => option === value) ?? "matches")}>
          <TabsList variant="line" className="-ml-1.5">
            {views.map((value) => (
              <TabsTrigger key={value} value={value} className="px-2 text-[15px]">
                {t.views[value]}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="matches" className="pt-4">
            {shown.matches.length > 0 && (
              <div className="grid gap-3">
                <div className="overflow-x-auto">
                  <table className="text-sm whitespace-nowrap">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th scope="col" className="py-2 pr-8 font-normal">
                          {t.number}
                        </th>
                        <th scope="col" className="py-2 pr-8 font-normal">
                          {t.match}
                        </th>
                        <th scope="col" className="py-2 pr-8 font-normal">
                          {t.position}
                        </th>
                        {names.map((name, index) => (
                          <th key={index} scope="col" className="py-2 pr-8 font-mono font-normal">
                            {name ?? index + 1}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {shown.matches.slice(0, tableLimit).map((match, index) => (
                        <tr key={index} className="align-top">
                          <td className="py-2 pr-8 text-muted-foreground tabular-nums">{index + 1}</td>
                          <td className="py-2 pr-8 font-mono">
                            <Cell value={match.text} empty={t.empty} />
                          </td>
                          <td className="py-2 pr-8 tabular-nums">{match.index}</td>
                          {names.map((_, group) => (
                            <td key={group} className="py-2 pr-8 font-mono">
                              <Cell value={match.groups[group] ?? null} empty={t.empty} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {shown.matches.length > tableLimit && (
                  <p className="text-sm text-muted-foreground">{t.tableLimited(number(tableLimit))}</p>
                )}
              </div>
            )}
          </TabsContent>
          <TabsContent value="replace" className="grid gap-4 pt-4">
            <div className="grid gap-2">
              <Label htmlFor={`${id}-replacement`}>{t.replacement}</Label>
              <Input
                id={`${id}-replacement`}
                value={replacement}
                onChange={(event) => setReplacement(event.target.value)}
                autoComplete="off"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                aria-describedby={`${id}-replacement-hint`}
                className="font-mono md:text-[15px]"
              />
              <p id={`${id}-replacement-hint`} className="text-sm text-muted-foreground">
                {t.replacementHint}
              </p>
            </div>
            {shown.replaced !== null && (
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-4">
                  <span id={`${id}-result`} className="text-sm font-medium">
                    {t.result}
                  </span>
                  <CopyButton lang={lang} size="sm" value={shown.replaced} />
                </div>
                <Textarea
                  readOnly
                  aria-labelledby={`${id}-result`}
                  value={shown.replaced}
                  spellCheck={false}
                  className="min-h-24 p-4 font-mono text-[14px] leading-relaxed md:text-[14px]"
                />
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
