/**
 * Zero-dependency, CSP-safe recursive-descent math expression evaluator.
 * Supports: + - * / ^ ! %, parentheses, implicit multiplication (2x, 3sin(x)),
 * constants (pi, π, e, tau, phi), trig/log/exp/root functions, RAD/DEG mode,
 * and variables (e.g. `{ x: 2 }`).
 */

type Tok =
  | { type: "num"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: string }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "comma" };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  π: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2,
};

function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || n > 170 || Math.floor(n) !== n) return Number.NaN;
  let acc = 1;
  for (let i = 2; i <= n; i += 1) acc *= i;
  return acc;
}

function tokenize(raw: string): Tok[] {
  const input = raw
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\*\*/g, "^")
    .trim();
  const rawTokens: Tok[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/\d/.test(ch) || (ch === "." && /\d/.test(input[i + 1] ?? ""))) {
      let j = i;
      while (j < input.length && /[\d.]/.test(input[j])) j += 1;
      if ((input[j] === "e" || input[j] === "E") && /[+\-\d]/.test(input[j + 1] ?? "")) {
        j += 1;
        if (input[j] === "+" || input[j] === "-") j += 1;
        while (j < input.length && /\d/.test(input[j])) j += 1;
      }
      const value = Number(input.slice(i, j));
      if (!Number.isFinite(value)) throw new Error("Invalid number");
      rawTokens.push({ type: "num", value });
      i = j;
      continue;
    }
    if (/[a-zA-Z_π]/.test(ch)) {
      let j = i;
      while (j < input.length && /[a-zA-Z0-9_π]/.test(input[j])) j += 1;
      rawTokens.push({ type: "ident", value: input.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if (ch === "(") {
      rawTokens.push({ type: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      rawTokens.push({ type: "rparen" });
      i += 1;
      continue;
    }
    if (ch === ",") {
      rawTokens.push({ type: "comma" });
      i += 1;
      continue;
    }
    if ("+-*/^!%".includes(ch)) {
      rawTokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    throw new Error(`Unexpected token: ${ch}`);
  }

  // Insert implicit multiplication tokens (e.g. `2x`, `2(x+1)`, `(x)(x+1)`, `3sin(x)`, `x pi`)
  const out: Tok[] = [];
  for (let k = 0; k < rawTokens.length; k += 1) {
    const cur = rawTokens[k];
    const prev = out.at(-1);
    if (prev) {
      const prevEndsValue =
        prev.type === "num" ||
        prev.type === "rparen" ||
        (prev.type === "op" && (prev.value === "!" || prev.value === "%")) ||
        (prev.type === "ident" && cur.type !== "lparen");
      const curStartsValue = cur.type === "num" || cur.type === "ident" || cur.type === "lparen";
      // Don't insert `*` between function name and `(`
      const isFuncCall = prev.type === "ident" && cur.type === "lparen" && isFunctionName(prev.value);
      if (prevEndsValue && curStartsValue && !isFuncCall) {
        out.push({ type: "op", value: "*" });
      }
    }
    out.push(cur);
  }
  return out;
}

function isFunctionName(name: string): boolean {
  return [
    "sin",
    "cos",
    "tan",
    "asin",
    "acos",
    "atan",
    "sinh",
    "cosh",
    "tanh",
    "sqrt",
    "cbrt",
    "abs",
    "ln",
    "log",
    "log10",
    "log2",
    "exp",
    "floor",
    "ceil",
    "round",
    "sign",
    "min",
    "max",
    "pow",
  ].includes(name);
}

export type EvalOptions = {
  vars?: Record<string, number>;
  angleMode?: "rad" | "deg";
};

export function evaluateMath(expression: string, options: EvalOptions = {}): number {
  const tokens = tokenize(expression);
  if (tokens.length === 0) throw new Error("Empty expression");
  const vars = options.vars ?? {};
  const toRad = options.angleMode === "deg" ? Math.PI / 180 : 1;
  const fromRad = options.angleMode === "deg" ? 180 / Math.PI : 1;
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function callFunc(name: string, args: number[]): number {
    const a = args[0] ?? Number.NaN;
    switch (name) {
      case "sin":
        return Math.sin(a * toRad);
      case "cos":
        return Math.cos(a * toRad);
      case "tan":
        return Math.tan(a * toRad);
      case "asin":
        return Math.asin(a) * fromRad;
      case "acos":
        return Math.acos(a) * fromRad;
      case "atan":
        return Math.atan(a) * fromRad;
      case "sinh":
        return Math.sinh(a);
      case "cosh":
        return Math.cosh(a);
      case "tanh":
        return Math.tanh(a);
      case "sqrt":
        return Math.sqrt(a);
      case "cbrt":
        return Math.cbrt(a);
      case "abs":
        return Math.abs(a);
      case "ln":
        return Math.log(a);
      case "log":
      case "log10":
        return Math.log10(a);
      case "log2":
        return Math.log2(a);
      case "exp":
        return Math.exp(a);
      case "floor":
        return Math.floor(a);
      case "ceil":
        return Math.ceil(a);
      case "round":
        return Math.round(a);
      case "sign":
        return Math.sign(a);
      case "min":
        return Math.min(...args);
      case "max":
        return Math.max(...args);
      case "pow":
        return Math.pow(a, args[1] ?? 1);
      default:
        throw new Error(`Unknown function: ${name}`);
    }
  }

  function parseAddSub(): number {
    let left = parseMulDiv();
    while (peek()?.type === "op" && (peek() as { value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { value: string }).value;
      const right = parseMulDiv();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseMulDiv(): number {
    let left = parseUnary();
    while (peek()?.type === "op" && ((peek() as { value: string }).value === "*" || (peek() as { value: string }).value === "/")) {
      const op = (consume() as { value: string }).value;
      const right = parseUnary();
      left = op === "*" ? left * right : left / right;
    }
    return left;
  }

  function parseUnary(): number {
    if (peek()?.type === "op" && ((peek() as { value: string }).value === "+" || (peek() as { value: string }).value === "-")) {
      const op = (consume() as { value: string }).value;
      const val = parseUnary();
      return op === "-" ? -val : val;
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePostfix();
    if (peek()?.type === "op" && (peek() as { value: string }).value === "^") {
      consume();
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek()?.type === "op" && ((peek() as { value: string }).value === "!" || (peek() as { value: string }).value === "%")) {
      const op = (consume() as { value: string }).value;
      val = op === "!" ? factorial(val) : val / 100;
    }
    return val;
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of expression");
    if (tok.type === "num") {
      consume();
      return tok.value;
    }
    if (tok.type === "lparen") {
      consume();
      const val = parseAddSub();
      if (peek()?.type !== "rparen") throw new Error("Unclosed parenthesis");
      consume();
      return val;
    }
    if (tok.type === "ident") {
      consume();
      if (peek()?.type === "lparen" && isFunctionName(tok.value)) {
        consume();
        const args: number[] = [];
        if (peek()?.type !== "rparen") {
          args.push(parseAddSub());
          while (peek()?.type === "comma") {
            consume();
            args.push(parseAddSub());
          }
        }
        if (peek()?.type !== "rparen") throw new Error("Unclosed function call");
        consume();
        return callFunc(tok.value, args);
      }
      if (tok.value in vars) return vars[tok.value];
      if (tok.value in CONSTANTS) return CONSTANTS[tok.value];
      throw new Error(`Unknown symbol: ${tok.value}`);
    }
    throw new Error("Invalid syntax");
  }

  const result = parseAddSub();
  if (pos < tokens.length) throw new Error("Unexpected trailing tokens");
  return result;
}

export function tryEvaluateMath(expression: string, options: EvalOptions = {}): number | null {
  try {
    const value = evaluateMath(expression, options);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}
