import { type AngleMode, type Calculation, calculate } from "~/lib/math-eval";
import { type Decimal, parseNumber } from "~/lib/numbers";

export type Entry = { expression: string; value: number; angle: AngleMode };

export type Calculator = {
  text: string;
  caret: number;
  done: boolean;
  prior: number | null;
  memory: number;
  angle: AngleMode;
  history: Entry[];
};

export type Key =
  | { kind: "piece"; text: string }
  | { kind: "decimal" }
  | { kind: "exponent" }
  | { kind: "equals" }
  | { kind: "clear" }
  | { kind: "erase" }
  | { kind: "sign" }
  | { kind: "random" }
  | { kind: "memory"; action: "clear" | "recall" | "add" | "subtract" }
  | { kind: "move"; step: -1 | 1 }
  | { kind: "paste"; text: string }
  | { kind: "reuse"; entry: Entry };

export type Context = { decimal: Decimal; selection?: readonly [number, number] | null; random?: number };

export const start: Calculator = { text: "", caret: 0, done: false, prior: null, memory: 0, angle: "deg", history: [] };

export const historyLimit = 50;

const units = [
  "sinh⁻¹(",
  "cosh⁻¹(",
  "tanh⁻¹(",
  "sin⁻¹(",
  "cos⁻¹(",
  "tan⁻¹(",
  "sinh(",
  "cosh(",
  "tanh(",
  "sin(",
  "cos(",
  "tan(",
  "abs(",
  "10^(",
  "ln(",
  "log(",
  "ʸ√(",
  "e^(",
  " mod ",
  "Ans",
  "√(",
  "∛(",
  "⁻¹",
];

const continuing = new Set(["+", "−", "×", "÷", "^", "ʸ√(", " mod ", "C", "P", "²", "³", "⁻¹", "!", "%"]);

const binaryOnly = new Set(["+", "×", "÷", "^", "ʸ√(", " mod ", "C", "P", "²", "³", "⁻¹", "!", "%"]);

const operators = "+−×÷^(EC P";

function endsValue(char: string | undefined) {
  return char !== undefined && /[\d.,)π²³¹!%es]/.test(char);
}

function endsNumber(char: string | undefined) {
  return char !== undefined && /[\d.,)π²³¹!%]/.test(char);
}

function isDigitLike(char: string | undefined) {
  return char !== undefined && /[\d.,]/.test(char);
}

export function evaluate(state: Calculator, decimal: Decimal): Calculation | null {
  if (!state.text.trim()) return null;
  return calculate(state.text, { angleMode: state.angle, ans: state.prior ?? 0, decimal });
}

export function closeParentheses(text: string) {
  const missing = [...text].reduce((count, char) => count + (char === "(" ? 1 : char === ")" ? -1 : 0), 0);
  return missing > 0 ? text + ")".repeat(missing) : text;
}

export function literal(value: number, decimal: Decimal) {
  const text = String(Number(value.toPrecision(15)))
    .replace("e+", "E")
    .replace("e-", "E−")
    .replace("-", "−")
    .replace(".", decimal);
  return value < 0 ? `(${text})` : text;
}

export function inlineAnswer(text: string, answer: number, decimal: Decimal) {
  return text.replace(/ans/gi, (match, at: number) => {
    const shown = literal(answer, decimal);
    const wrap = !shown.startsWith("(") && (shown.includes("E") || isDigitLike(text[at - 1]) || isDigitLike(text[at + match.length]));
    return wrap ? `(${shown})` : shown;
  });
}

function selectionOf(state: Calculator, context: Context): [number, number] {
  const [from, to] = context.selection ?? [state.caret, state.caret];
  const clamp = (at: number) => Math.min(Math.max(at, 0), state.text.length);
  return [clamp(Math.min(from, to)), clamp(Math.max(from, to))];
}

function placed(state: Calculator, text: string, caret: number): Calculator {
  return { ...state, text, caret, done: false };
}

function put(state: Calculator, piece: string, context: Context): Calculator {
  const [from, to] = selectionOf(state, context);
  const text = state.text.slice(0, from) + piece + state.text.slice(to);
  return placed(state, text, from + piece.length);
}

export function answerOf(state: Calculator, decimal: Decimal) {
  if (!state.done) return state.prior;
  return evaluate(state, decimal)?.value ?? state.prior;
}

function fresh(state: Calculator, decimal: Decimal, text: string): Calculator {
  return { ...state, text, caret: text.length, done: false, prior: answerOf(state, decimal) };
}

function addPiece(state: Calculator, piece: string, context: Context): Calculator {
  if (state.done) {
    if (piece === ")") return state;
    const answer = answerOf(state, context.decimal);
    if (continuing.has(piece)) return answer === null ? state : fresh(state, context.decimal, `Ans${piece}`);
    return fresh(state, context.decimal, piece);
  }
  const [from] = selectionOf(state, context);
  const before = state.text.slice(0, from);
  if (binaryOnly.has(piece) && before.trim() === "") {
    return state.prior === null ? state : put(state, `Ans${piece}`, context);
  }
  return put(state, piece.length > 1 && /^\d/.test(piece) && endsValue(before.at(-1)) ? `×${piece}` : piece, context);
}

function addLiteral(state: Calculator, value: number, context: Context): Calculator {
  const shown = literal(value, context.decimal);
  if (state.done) return fresh(state, context.decimal, shown);
  const [from] = selectionOf(state, context);
  return put(state, endsValue(state.text[from - 1]) ? `×${shown}` : shown, context);
}

function currentNumber(before: string, decimal: Decimal) {
  const match = /[\d.,]*$/.exec(before)?.[0] ?? "";
  return { text: match, hasMark: match.includes(decimal) || match.includes(".") };
}

function addDecimal(state: Calculator, context: Context): Calculator {
  const { decimal } = context;
  if (state.done) return fresh(state, decimal, `0${decimal}`);
  const [from] = selectionOf(state, context);
  const before = state.text.slice(0, from);
  const number = currentNumber(before, decimal);
  if (number.hasMark || before.endsWith("E")) return state;
  return put(state, number.text ? decimal : `0${decimal}`, context);
}

function addExponent(state: Calculator, context: Context): Calculator {
  if (state.done) return fresh(state, context.decimal, "1E");
  const [from] = selectionOf(state, context);
  const before = state.text.slice(0, from);
  const last = before.at(-1);
  if (last === "E") return state;
  if (isDigitLike(last)) return put(state, "E", context);
  return put(state, endsValue(last) ? "×1E" : "1E", context);
}

function operandStart(text: string, end: number): number | null {
  let at = end;
  while (at > 0 && /[²³!%]/.test(text[at - 1])) at -= 1;
  if (text.slice(0, at).endsWith("⁻¹")) at -= 2;
  if (at === 0) return null;
  const last = text[at - 1];
  if (last === ")") {
    let depth = 0;
    for (let index = at - 1; index >= 0; index -= 1) {
      if (text[index] === ")") depth += 1;
      if (text[index] === "(") depth -= 1;
      if (depth === 0) {
        const head = units.find((unit) => unit.endsWith("(") && text.slice(0, index + 1).endsWith(unit));
        return index + 1 - (head?.length ?? 1);
      }
    }
    return null;
  }
  if (text.slice(0, at).endsWith("Ans")) return at - 3;
  if (last === "π" || last === "e") return at - 1;
  if (!isDigitLike(last)) return null;
  let begin = at;
  while (begin > 0 && isDigitLike(text[begin - 1])) begin -= 1;
  if (text[begin - 1] === "−" && text[begin - 2] === "E") begin -= 1;
  if (text[begin - 1] === "E") {
    begin -= 1;
    while (begin > 0 && isDigitLike(text[begin - 1])) begin -= 1;
  }
  return begin;
}

function toggleSign(state: Calculator, context: Context): Calculator {
  if (state.done) return answerOf(state, context.decimal) === null ? state : fresh(state, context.decimal, "−Ans");
  const [from, to] = selectionOf(state, context);
  if (from !== to) return state;
  const text = state.text;
  const begin = operandStart(text, from);
  if (begin === null) return put(state, "−", context);
  const sign = text[begin - 1];
  const previous = text[begin - 2];
  const unarySign = begin - 1 === 0 || previous === undefined || operators.includes(previous) || previous === " ";
  if (sign === "−" && unarySign) return placed(state, text.slice(0, begin - 1) + text.slice(begin), from - 1);
  if (sign === "−") return placed(state, `${text.slice(0, begin - 1)}+${text.slice(begin)}`, from);
  if (sign === "+") return placed(state, `${text.slice(0, begin - 1)}−${text.slice(begin)}`, from);
  if (endsValue(sign)) return placed(state, `${text.slice(0, begin)}(−${text.slice(begin, from)})${text.slice(from)}`, from + 3);
  return placed(state, `${text.slice(0, begin)}−${text.slice(begin)}`, from + 1);
}

function erase(state: Calculator, context: Context): Calculator {
  if (state.done) {
    const text = state.text;
    const unit = units.find((candidate) => text.endsWith(candidate));
    const kept = text.slice(0, text.length - (unit?.length ?? 1));
    return { ...state, text: kept, caret: kept.length, done: false };
  }
  const [from, to] = selectionOf(state, context);
  if (from !== to) return placed(state, state.text.slice(0, from) + state.text.slice(to), from);
  if (from === 0) return state;
  const before = state.text.slice(0, from);
  const size = units.find((unit) => before.endsWith(unit))?.length ?? 1;
  return placed(state, before.slice(0, -size) + state.text.slice(from), from - size);
}

function move(state: Calculator, step: -1 | 1, context: Context): Calculator {
  const [from, to] = selectionOf(state, context);
  const text = state.text;
  if (step < 0) {
    if (from !== to) return { ...state, caret: from };
    const size = units.find((unit) => text.slice(0, from).endsWith(unit))?.length ?? 1;
    return { ...state, caret: Math.max(0, from - size) };
  }
  if (from !== to) return { ...state, caret: to };
  const size = units.find((unit) => text.startsWith(unit, to))?.length ?? 1;
  return { ...state, caret: Math.min(text.length, to + size) };
}

export function equals(state: Calculator, decimal: Decimal): Calculator {
  if (!state.text.trim()) return state;
  if (state.done) {
    const answer = evaluate(state, decimal)?.value;
    if (answer === undefined || !/ans/i.test(state.text)) return state;
    return record({ ...state, prior: answer }, decimal);
  }
  const text = closeParentheses(state.text);
  return record({ ...state, text, caret: text.length, done: true }, decimal);
}

function record(state: Calculator, decimal: Decimal): Calculator {
  const value = evaluate(state, decimal)?.value;
  if (value === undefined) return state;
  const expression = inlineAnswer(state.text, state.prior ?? 0, decimal);
  const entry: Entry = { expression, value, angle: state.angle };
  const latest = state.history[0];
  const repeated = latest && latest.expression === entry.expression && latest.value === value && latest.angle === entry.angle;
  return { ...state, history: repeated ? state.history : [entry, ...state.history].slice(0, historyLimit) };
}

function memory(state: Calculator, action: "clear" | "recall" | "add" | "subtract", context: Context): Calculator {
  if (action === "clear") return { ...state, memory: 0 };
  if (action === "recall") return addLiteral(state, state.memory, context);
  if (!state.text.trim()) return state;
  const settled = state.done ? state : equals(state, context.decimal);
  const value = evaluate(settled, context.decimal)?.value;
  if (value === undefined) return settled;
  const total = settled.memory + (action === "add" ? value : -value);
  const tidy = Number(total.toPrecision(15));
  return { ...settled, memory: Math.abs(tidy) < 1e-300 ? 0 : tidy };
}

export type Shown = { mantissa: string; exponent?: number };

function parts(value: number) {
  const rounded = Number(value.toPrecision(12));
  const [mantissa, exponent] = rounded.toExponential(11).split("e");
  const power = Number(exponent);
  return { rounded, mantissa: Number(mantissa), exponent: power, scientific: rounded !== 0 && (power >= 12 || power < -6) };
}

function withMinus(text: string) {
  return text.replace(/-/g, "−");
}

export function showResult(value: number, locale: string): Shown {
  const { rounded, mantissa, exponent, scientific } = parts(value);
  if (scientific) return { mantissa: withMinus(new Intl.NumberFormat(locale, { maximumFractionDigits: 11 }).format(mantissa)), exponent };
  return { mantissa: withMinus(new Intl.NumberFormat(locale, { maximumSignificantDigits: 12 }).format(rounded)) };
}

export function resultText(value: number, decimal: Decimal) {
  const { rounded, mantissa, exponent, scientific } = parts(value);
  return (scientific ? `${mantissa}E${exponent}` : String(rounded)).replace(".", decimal);
}

export function normalizePaste(raw: string, locale: string, decimal: Decimal) {
  const compact = raw
    .replace(/[\r\n\t]+/g, " ")
    .replace(/=+\s*$/, "")
    .trim()
    .replace(/(\d)e([+\-−]?\d)/g, "$1E$2")
    .replace(/(?<=[\d)])\s*[xX]\s*(?=[\d(])/g, "×")
    .replace(/\*\*/g, "^")
    .replace(/\*/g, "×")
    .replace(/\//g, "÷")
    .replace(/[-–]/g, "−");
  return compact.replace(/\d[\d.,'\u00a0\u202f ]*\d|\d/g, (chunk) => {
    if (!/[.,]/.test(chunk) && !/\s/.test(chunk)) return chunk;
    const value = parseNumber(chunk, locale);
    return value === null ? chunk : String(value).replace(".", decimal);
  });
}

const typedSymbols: Record<string, string> = { "*": "×", "/": "÷", "-": "−", "÷": "÷", "×": "×", "−": "−", "+": "+" };

export function keyFromKeyboard(key: string, decimal: Decimal, before: string): Key | "block" | null {
  if (key === "Enter" || key === "=") return { kind: "equals" };
  if (key === "Escape") return { kind: "clear" };
  if (key === "Backspace") return { kind: "erase" };
  if (key.length !== 1) return null;
  if (key === "." || (key === "," && decimal === ",")) return { kind: "decimal" };
  if (key === "E") return { kind: "exponent" };
  if ((key === "x" || key === "X") && endsNumber(before.at(-1))) return { kind: "piece", text: "×" };
  const symbol = typedSymbols[key];
  if (symbol) return { kind: "piece", text: symbol };
  if (/[\d a-zA-Z(),!%^π√∛²³]/.test(key)) return { kind: "piece", text: key };
  return "block";
}

export function normalizeTyped(text: string, decimal: Decimal) {
  const symbols = text.replace(/\*/g, "×").replace(/\//g, "÷").replace(/-/g, "−");
  return decimal === "," ? symbols.replace(/\./g, ",") : symbols;
}

export function press(state: Calculator, key: Key, context: Context): Calculator {
  switch (key.kind) {
    case "piece":
      return addPiece(state, key.text, context);
    case "decimal":
      return addDecimal(state, context);
    case "exponent":
      return addExponent(state, context);
    case "equals":
      return equals(state, context.decimal);
    case "clear":
      return { ...state, text: "", caret: 0, done: false, prior: answerOf(state, context.decimal) };
    case "erase":
      return erase(state, context);
    case "sign":
      return toggleSign(state, context);
    case "random":
      return addLiteral(state, Math.round((context.random ?? Math.random()) * 1000) / 1000, context);
    case "memory":
      return memory(state, key.action, context);
    case "move":
      return move(state, key.step, context);
    case "paste":
      return state.done ? fresh(state, context.decimal, key.text) : put(state, key.text, context);
    case "reuse":
      return {
        ...state,
        text: key.entry.expression,
        caret: key.entry.expression.length,
        done: true,
        prior: answerOf(state, context.decimal),
        angle: key.entry.angle,
      };
  }
}
