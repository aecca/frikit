import { cn } from "cn";
import { type ClipboardEvent, type KeyboardEvent, type ReactNode, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { ArrowLeftIcon, ArrowRightIcon, BackspaceIcon } from "~/components/icons";
import { LinkButton } from "~/components/link-button";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { useLinkState } from "~/lib/link-state";
import type { AngleMode } from "~/lib/math-eval";
import { decimalOf, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { linkDefaults, linkFields } from "./link";
import {
  type Calculator,
  type Key,
  type Shown,
  closeParentheses,
  evaluate,
  inlineAnswer,
  keyFromKeyboard,
  normalizePaste,
  normalizeTyped,
  press,
  resultText,
  showResult,
  start,
} from "./logic";

type Tone = "function" | "digit" | "operator" | "equals";

const tones: Record<Tone, { variant: "secondary" | "outline" | "default"; className: string }> = {
  function: { variant: "secondary", className: "h-10 text-[15px] @sm/calc:h-11" },
  digit: { variant: "outline", className: "h-12 text-[21px] @sm/calc:h-13" },
  operator: { variant: "secondary", className: "h-12 text-[21px] @sm/calc:h-13" },
  equals: { variant: "default", className: "h-12 text-[21px] @sm/calc:h-13" },
};

type Pad = { id: string; label: ReactNode; name?: string; tone: Tone; press: () => void; pressed?: boolean };

function PadButton({ pad }: { pad: Pad }) {
  const tone = tones[pad.tone];
  return (
    <Button
      variant={tone.variant}
      aria-label={pad.name}
      aria-pressed={pad.pressed}
      onMouseDown={(event) => event.preventDefault()}
      onClick={pad.press}
      className={cn(
        "w-full min-w-0 px-0 font-normal tabular-nums [&_svg:not([class*='size-'])]:size-5",
        tone.className,
        pad.pressed !== undefined && "aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:hover:bg-foreground/85",
      )}
    >
      <span>{pad.label}</span>
    </Button>
  );
}

function Figure({ shown }: { shown: Shown }) {
  if (shown.exponent === undefined) return shown.mantissa;
  return (
    <>
      {shown.mantissa}
      <span className="font-normal text-muted-foreground"> × 10</span>
      <sup>{String(shown.exponent).replace("-", "−")}</sup>
    </>
  );
}

function sizeFor(shown: Shown | null) {
  const length = shown ? shown.mantissa.length + (shown.exponent === undefined ? 0 : 6) : 1;
  if (length <= 10) return "text-[44px]";
  if (length <= 14) return "text-[36px]";
  if (length <= 18) return "text-[29px]";
  return "text-[23px]";
}

export default function ScientificCalculator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["scientific-calculator"].ui;
  const keys = t.keys;
  const locale = useNumberLocale(lang);
  const decimal = decimalOf(locale);
  const [state, setState] = useState<Calculator>(start);
  const [inverse, setInverse] = useState(false);
  const [hyperbolic, setHyperbolic] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const fieldId = useId();
  const historyId = useId();

  const link = useLinkState({
    lang,
    fields: linkFields,
    values: { calc: inlineAnswer(state.text, state.prior ?? 0, decimal), angle: state.angle },
    defaults: linkDefaults,
    apply: (found) => {
      const text = closeParentheses(found.calc ?? "");
      setState((current) => ({ ...current, text, caret: text.length, done: text !== "", angle: found.angle ?? linkDefaults.angle }));
    },
  });

  const result = evaluate(state, decimal);
  const value = result?.value;
  const shown = value === undefined ? null : showResult(value, locale);
  const problem = state.done ? result?.problem : undefined;

  const dispatch = (key: Key, focus = false) => {
    const field = input.current;
    const selection = field && document.activeElement === field ? ([field.selectionStart ?? 0, field.selectionEnd ?? 0] as const) : null;
    if (focus) field?.focus({ preventScroll: true });
    const random = key.kind === "random" ? Math.random() : undefined;
    setState((current) => press(current, key, { decimal, selection, random }));
  };

  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    if (document.activeElement === field) field.setSelectionRange(state.caret, state.caret);
    else field.scrollLeft = field.scrollWidth;
  }, [state.text, state.caret]);

  const onWindowKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.key === " ") return;
    const target = event.target;
    if (!(target instanceof Element) || target === input.current) return;
    if (target !== document.body && !root.current?.contains(target)) return;
    if (target.closest("input, textarea, select, [contenteditable], [role=dialog]")) return;
    if (event.key === "Enter" && target.closest("button, a")) return;
    const key = keyFromKeyboard(event.key, decimal, state.text.slice(0, state.caret));
    if (!key || key === "block") return;
    event.preventDefault();
    dispatch(key);
  });

  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => onWindowKey(event);
    window.addEventListener("keydown", listener, true);
    return () => window.removeEventListener("keydown", listener, true);
  }, []);

  const onFieldKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const field = event.currentTarget;
    const key = keyFromKeyboard(event.key, decimal, field.value.slice(0, field.selectionStart ?? 0));
    if (key === null) return;
    event.preventDefault();
    if (key !== "block") dispatch(key);
  };

  const onFieldPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const text = normalizePaste(event.clipboardData.getData("text"), locale, decimal);
    if (text) dispatch({ kind: "paste", text });
  };

  const piece = (text: string) => () => dispatch({ kind: "piece", text });
  const trig = (base: "sin" | "cos" | "tan"): Pad => {
    const name = hyperbolic ? (`${base}h` as const) : base;
    return {
      id: base,
      label: (
        <>
          {name}
          {inverse && <sup>−1</sup>}
        </>
      ),
      name: keys[inverse ? (`a${name}` as const) : name],
      tone: "function",
      press: piece(`${name}${inverse ? "⁻¹" : ""}(`),
    };
  };

  const functionPads: Pad[] = [
    { id: "inverse", label: "Inv", name: keys.inverse, tone: "function", pressed: inverse, press: () => setInverse((on) => !on) },
    { id: "hyperbolic", label: "hyp", name: keys.hyperbolic, tone: "function", pressed: hyperbolic, press: () => setHyperbolic((on) => !on) },
    trig("sin"),
    trig("cos"),
    trig("tan"),
    { id: "pi", label: "π", name: keys.pi, tone: "function", press: piece("π") },
    { id: "square", label: <>x<sup>2</sup></>, name: keys.square, tone: "function", press: piece("²") },
    { id: "cube", label: <>x<sup>3</sup></>, name: keys.cube, tone: "function", press: piece("³") },
    { id: "power", label: <>x<sup>y</sup></>, name: keys.power, tone: "function", press: piece("^") },
    { id: "exp", label: <>e<sup>x</sup></>, name: keys.exp, tone: "function", press: piece("e^(") },
    { id: "ten", label: <>10<sup>x</sup></>, name: keys.tenPower, tone: "function", press: piece("10^(") },
    { id: "euler", label: "e", name: keys.euler, tone: "function", press: piece("e") },
    { id: "sqrt", label: "√x", name: keys.sqrt, tone: "function", press: piece("√(") },
    { id: "cbrt", label: <><sup>3</sup>√x</>, name: keys.cbrt, tone: "function", press: piece("∛(") },
    { id: "root", label: <><sup>y</sup>√x</>, name: keys.root, tone: "function", press: piece("ʸ√(") },
    { id: "ln", label: "ln", name: keys.ln, tone: "function", press: piece("ln(") },
    { id: "log", label: "log", name: keys.log, tone: "function", press: piece("log(") },
    { id: "factorial", label: "n!", name: keys.factorial, tone: "function", press: piece("!") },
    { id: "reciprocal", label: "1/x", name: keys.reciprocal, tone: "function", press: piece("⁻¹") },
    { id: "abs", label: "|x|", name: keys.abs, tone: "function", press: piece("abs(") },
    { id: "mod", label: "mod", name: keys.mod, tone: "function", press: piece(" mod ") },
    { id: "combinations", label: "nCr", name: keys.combinations, tone: "function", press: piece("C") },
    { id: "permutations", label: "nPr", name: keys.permutations, tone: "function", press: piece("P") },
    { id: "random", label: "Rand", name: keys.random, tone: "function", press: () => dispatch({ kind: "random" }) },
    { id: "open", label: "(", name: keys.open, tone: "function", press: piece("(") },
    { id: "close", label: ")", name: keys.close, tone: "function", press: piece(")") },
    { id: "percent", label: "%", name: keys.percent, tone: "function", press: piece("%") },
    { id: "sign", label: "±", name: keys.sign, tone: "function", press: () => dispatch({ kind: "sign" }) },
    { id: "left", label: <ArrowLeftIcon />, name: keys.left, tone: "function", press: () => dispatch({ kind: "move", step: -1 }, true) },
    { id: "right", label: <ArrowRightIcon />, name: keys.right, tone: "function", press: () => dispatch({ kind: "move", step: 1 }, true) },
  ];

  const digit = (text: string): Pad => ({ id: text, label: text, tone: "digit", press: piece(text) });

  const numberPads: Pad[] = [
    digit("7"),
    digit("8"),
    digit("9"),
    { id: "erase", label: <BackspaceIcon />, name: keys.erase, tone: "operator", press: () => dispatch({ kind: "erase" }) },
    { id: "clear", label: "AC", name: keys.clear, tone: "operator", press: () => dispatch({ kind: "clear" }) },
    digit("4"),
    digit("5"),
    digit("6"),
    { id: "times", label: "×", name: keys.times, tone: "operator", press: piece("×") },
    { id: "divide", label: "÷", name: keys.divide, tone: "operator", press: piece("÷") },
    digit("1"),
    digit("2"),
    digit("3"),
    { id: "plus", label: "+", name: keys.plus, tone: "operator", press: piece("+") },
    { id: "minus", label: "−", name: keys.minus, tone: "operator", press: piece("−") },
    digit("0"),
    { id: "decimal", label: decimal, name: keys.decimal, tone: "digit", press: () => dispatch({ kind: "decimal" }) },
    { id: "exponent", label: "EXP", name: keys.exponent, tone: "digit", press: () => dispatch({ kind: "exponent" }) },
    { id: "ans", label: "Ans", name: keys.ans, tone: "digit", press: piece("Ans") },
    { id: "equals", label: "=", name: keys.equals, tone: "equals", press: () => dispatch({ kind: "equals" }) },
  ];

  const memoryPads = [
    { id: "MC", name: keys.memoryClear, action: "clear" },
    { id: "MR", name: keys.memoryRecall, action: "recall" },
    { id: "M+", name: keys.memoryAdd, action: "add" },
    { id: "M−", name: keys.memorySubtract, action: "subtract" },
  ] as const;

  const memoryShown = showResult(state.memory, locale);
  const memoryText = memoryShown.exponent === undefined ? memoryShown.mantissa : `${memoryShown.mantissa} × 10^${memoryShown.exponent}`;

  return (
    <div
      ref={root}
      className="grid grid-cols-[minmax(0,27rem)] items-start gap-10 @3xl/main:grid-cols-[minmax(0,27rem)_minmax(0,22rem)] @3xl/main:gap-12"
    >
      <div className="@container/calc grid gap-3 @3xl/main:gap-4">
        <div className="grid gap-1 rounded-2xl bg-muted/60 px-4 py-3 ring-ring/20 has-[input:focus-visible]:ring-3">
          <label htmlFor={fieldId} className="sr-only">
            {t.expression}
          </label>
          <div className="flex h-8 items-center gap-3">
            {state.memory !== 0 && (
              <span title={t.inMemory(memoryText)} className="text-[12px] font-medium text-muted-foreground">
                <span aria-hidden>M</span>
                <span className="sr-only">{t.inMemory(memoryText)}</span>
              </span>
            )}
            <input
              ref={input}
              id={fieldId}
              value={state.text}
              inputMode="none"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              onKeyDown={onFieldKey}
              onPaste={onFieldPaste}
              onChange={(event) => {
                const text = normalizeTyped(event.currentTarget.value, decimal);
                const caret = event.currentTarget.selectionStart ?? text.length;
                setState((current) => ({ ...current, text, caret, done: false }));
              }}
              onBlur={() => setState((current) => (current.caret === current.text.length ? current : { ...current, caret: current.text.length }))}
              className={cn(
                "h-8 min-w-0 flex-1 bg-transparent text-right text-[21px] tracking-wide outline-none",
                state.done ? "text-muted-foreground" : "text-foreground",
              )}
            />
          </div>
          <output
            htmlFor={fieldId}
            aria-live="polite"
            className={cn(
              "block h-14 truncate text-right leading-[3.5rem] font-semibold tracking-tight tabular-nums",
              problem ? "text-[21px] font-medium text-destructive" : sizeFor(shown),
              !state.done && "text-muted-foreground/70",
            )}
          >
            {problem ? (
              t.problems[problem]
            ) : state.done && shown ? (
              <Figure shown={shown} />
            ) : (
              <span aria-hidden>{state.text.trim() === "" ? "0" : shown && <Figure shown={shown} />}</span>
            )}
          </output>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl<AngleMode>
            aria-label={t.angle}
            value={state.angle}
            onValueChange={(angle) => setState((current) => ({ ...current, angle }))}
            options={[
              { value: "deg", label: <span aria-label={t.degrees}>DEG</span> },
              { value: "rad", label: <span aria-label={t.radians}>RAD</span> },
            ]}
          />
          <div role="group" aria-label={t.memory} className="flex gap-1">
            {memoryPads.map((pad) => (
              <Button
                key={pad.id}
                variant="ghost"
                size="sm"
                aria-label={pad.name}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => dispatch({ kind: "memory", action: pad.action })}
                className="px-2.5 font-normal"
              >
                {pad.id}
              </Button>
            ))}
          </div>
        </div>

        <div role="group" aria-label={t.keypad} className="grid gap-3">
          <div className="grid grid-cols-6 gap-1.5">
            {functionPads.map((pad) => (
              <PadButton key={pad.id} pad={pad} />
            ))}
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {numberPads.map((pad) => (
              <PadButton key={pad.id} pad={pad} />
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <CopyButton value={value === undefined ? "" : resultText(value, decimal)} label={t.copyResult} />
          <LinkButton link={link} />
        </div>
      </div>

      <section
        aria-labelledby={historyId}
        className="grid content-start gap-2 @3xl/main:grid-rows-[auto_minmax(0,1fr)] @3xl/main:self-stretch @3xl/main:[contain:size]"
      >
        <div className="flex min-h-8 items-center justify-between gap-3">
          <h2 id={historyId} className="text-sm font-medium">
            {t.history}
          </h2>
          {state.history.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setState((current) => ({ ...current, history: [] }))} className="-mr-3.5">
              {t.clearHistory}
            </Button>
          )}
        </div>
        {state.history.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.historyEmpty}</p>
        ) : (
          <ol className="-mx-3 grid max-h-[30rem] content-start overflow-y-auto @3xl/main:max-h-none">
            {state.history.map((entry, index) => {
              const answer = showResult(entry.value, locale);
              return (
                <li key={state.history.length - index}>
                  <button
                    type="button"
                    onClick={() => dispatch({ kind: "reuse", entry })}
                    className="grid w-full justify-items-end gap-0.5 rounded-xl px-3 py-2 text-right transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/20 focus-visible:ring-inset"
                  >
                    <span className="text-[13px] break-all text-muted-foreground">
                      {entry.expression}
                      {entry.angle === "rad" && " · RAD"}
                    </span>
                    <span className="text-[17px] font-medium tabular-nums">
                      = <Figure shown={answer} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
