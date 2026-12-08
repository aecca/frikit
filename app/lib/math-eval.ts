import type { Decimal } from "./numbers";

export type AngleMode = "rad" | "deg";

export type MathProblem = "syntax" | "divide" | "domain" | "overflow";

export type Calculation = { value: number; problem?: undefined } | { value?: undefined; problem: MathProblem };

export class MathError extends Error {
  readonly problem: MathProblem;

  constructor(problem: MathProblem) {
    super(problem);
    this.name = "MathError";
    this.problem = problem;
  }
}

export type EvalOptions = {
  vars?: Record<string, number>;
  angleMode?: AngleMode;
  ans?: number;
  decimal?: Decimal;
};

type Binary = "+" | "-" | "*" | "/" | "^" | "mod" | "C" | "P" | "root";

type Postfix = "!" | "%" | "²" | "³" | "⁻¹";

type Token =
  | { kind: "number"; value: number }
  | { kind: "constant"; name: string }
  | { kind: "function"; name: string }
  | { kind: "binary"; op: Binary }
  | { kind: "postfix"; op: Postfix }
  | { kind: "open" }
  | { kind: "close" }
  | { kind: "separator" };

const constants: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2,
};

const functionNames = [
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sinh",
  "cosh",
  "tanh",
  "asinh",
  "acosh",
  "atanh",
  "sqrt",
  "cbrt",
  "abs",
  "ln",
  "log",
  "log2",
  "log10",
  "exp",
  "floor",
  "ceil",
  "round",
  "sign",
  "min",
  "max",
  "pow",
];

const aliases: Record<string, string> = {
  sen: "sin",
  tg: "tan",
  senh: "sinh",
  tgh: "tanh",
  asen: "asin",
  arcsen: "asin",
  arcsin: "asin",
  arccos: "acos",
  arctan: "atan",
  arctg: "atan",
};

const inverses: Record<string, string> = {
  sin: "asin",
  cos: "acos",
  tan: "atan",
  sinh: "asinh",
  cosh: "acosh",
  tanh: "atanh",
};

const wordNames = [...functionNames, ...Object.keys(aliases), "pi", "tau", "phi", "ans", "mod"];

const symbols: Record<string, Token> = {
  "+": { kind: "binary", op: "+" },
  "-": { kind: "binary", op: "-" },
  "−": { kind: "binary", op: "-" },
  "–": { kind: "binary", op: "-" },
  "*": { kind: "binary", op: "*" },
  "×": { kind: "binary", op: "*" },
  "·": { kind: "binary", op: "*" },
  "/": { kind: "binary", op: "/" },
  "÷": { kind: "binary", op: "/" },
  "^": { kind: "binary", op: "^" },
  "!": { kind: "postfix", op: "!" },
  "%": { kind: "postfix", op: "%" },
  "²": { kind: "postfix", op: "²" },
  "³": { kind: "postfix", op: "³" },
  "(": { kind: "open" },
  "[": { kind: "open" },
  ")": { kind: "close" },
  "]": { kind: "close" },
  "π": { kind: "constant", name: "pi" },
  "√": { kind: "function", name: "sqrt" },
  "∛": { kind: "function", name: "cbrt" },
};

function syntax() {
  return new MathError("syntax");
}

function isDigit(char: string | undefined) {
  return char !== undefined && char >= "0" && char <= "9";
}

function isLetter(char: string | undefined) {
  return char !== undefined && ((char >= "a" && char <= "z") || (char >= "A" && char <= "Z"));
}

function isSign(char: string | undefined) {
  return char === "+" || char === "-" || char === "−";
}

function readNumber(input: string, start: number, decimals: string) {
  let end = start;
  let mantissa = "";
  let seenDecimal = false;
  while (end < input.length) {
    const char = input[end];
    if (isDigit(char)) mantissa += char;
    else if (decimals.includes(char) && !seenDecimal) {
      seenDecimal = true;
      mantissa += ".";
    } else break;
    end += 1;
  }
  if (input[end] !== undefined && decimals.includes(input[end])) throw syntax();
  let exponent = "";
  if (input[end] === "E") {
    const signed = isSign(input[end + 1]);
    const first = end + (signed ? 2 : 1);
    if (isDigit(input[first])) {
      exponent = signed && input[end + 1] !== "+" ? "-" : "";
      end = first;
      while (isDigit(input[end])) {
        exponent += input[end];
        end += 1;
      }
    }
  }
  const value = Number(exponent ? `${mantissa}e${exponent}` : mantissa);
  if (Number.isNaN(value)) throw syntax();
  return { value, end };
}

function readWord(run: string, vars: string[]): Token[] {
  const tokens: Token[] = [];
  const lower = run.toLowerCase();
  let at = 0;
  while (at < run.length) {
    let best = "";
    for (const name of [...wordNames, ...vars]) {
      if (name.length > best.length && name.length > 1 && lower.startsWith(name, at)) best = name;
    }
    if (best) {
      if (best === "mod") tokens.push({ kind: "binary", op: "mod" });
      else if (functionNames.includes(best) || best in aliases) tokens.push({ kind: "function", name: aliases[best] ?? best });
      else tokens.push({ kind: "constant", name: best });
      at += best.length;
      continue;
    }
    const char = run[at];
    if (char === "e") tokens.push({ kind: "constant", name: "e" });
    else if (char === "C" || char === "P") tokens.push({ kind: "binary", op: char });
    else if (vars.includes(char.toLowerCase())) tokens.push({ kind: "constant", name: char.toLowerCase() });
    else throw syntax();
    at += 1;
  }
  return tokens;
}

function tokenize(input: string, options: EvalOptions): Token[] {
  const decimals = options.decimal === "," ? ",." : ".";
  const separators = options.decimal === "," ? ";" : ",;";
  const vars = Object.keys(options.vars ?? {}).map((name) => name.toLowerCase());
  const tokens: Token[] = [];
  let at = 0;
  while (at < input.length) {
    const char = input[at];
    if (char === " " || char === "\t" || char === "\n" || char === "\u00a0") {
      at += 1;
      continue;
    }
    if (isDigit(char) || (decimals.includes(char) && isDigit(input[at + 1]))) {
      const { value, end } = readNumber(input, at, decimals);
      tokens.push({ kind: "number", value });
      at = end;
      continue;
    }
    if (isLetter(char)) {
      let end = at;
      while (isLetter(input[end])) end += 1;
      const words = readWord(input.slice(at, end), vars);
      if (words.some((word) => word.kind === "constant" && word.name === "ans" && options.ans === undefined)) throw syntax();
      at = end;
      const last = words.at(-1);
      if (last?.kind === "function" && last.name === "log") {
        const base = /^(10|2)(?=\()/.exec(input.slice(at));
        if (base) {
          last.name = `log${base[1]}`;
          at += base[1].length;
        }
      }
      tokens.push(...words);
      continue;
    }
    if (input.startsWith("⁻¹", at)) {
      const last = tokens.at(-1);
      if (last?.kind === "function") {
        const inverse = inverses[last.name];
        if (!inverse) throw syntax();
        last.name = inverse;
      } else tokens.push({ kind: "postfix", op: "⁻¹" });
      at += 2;
      continue;
    }
    if (input.startsWith("ʸ√", at)) {
      tokens.push({ kind: "binary", op: "root" });
      at += 2;
      continue;
    }
    if (input.startsWith("**", at)) {
      tokens.push({ kind: "binary", op: "^" });
      at += 2;
      continue;
    }
    if (separators.includes(char)) {
      tokens.push({ kind: "separator" });
      at += 1;
      continue;
    }
    const symbol = symbols[char];
    if (!symbol) throw syntax();
    tokens.push({ ...symbol });
    at += 1;
  }
  return tokens;
}

function tidy(value: number) {
  if (value === 0) return 0;
  const short = Number(value.toPrecision(12));
  return Math.abs(short - value) <= Math.abs(value) * 4e-15 ? short : value;
}

function startsValue(token: Token) {
  return token.kind === "number" || token.kind === "constant" || token.kind === "function" || token.kind === "open";
}

function run(source: string, options: EvalOptions) {
  const tokens = tokenize(source, options);
  if (tokens.length === 0) throw syntax();
  const angle = options.angleMode ?? "rad";
  const vars: Record<string, number> = {};
  for (const [name, value] of Object.entries(options.vars ?? {})) vars[name.toLowerCase()] = value;
  let at = 0;
  let depth = 0;
  let percent = false;
  let problem: MathProblem | null = null;

  const fail = (kind: MathProblem, value: number) => {
    problem ??= kind;
    return value;
  };

  const finish = (value: number) => {
    if (Number.isNaN(value)) return fail("domain", value);
    if (!Number.isFinite(value)) return fail("overflow", value);
    return tidy(value);
  };

  const add = (left: number, right: number) => {
    const sum = left + right;
    if (sum !== 0 && Math.abs(sum) <= Math.max(Math.abs(left), Math.abs(right)) * 1e-14) return 0;
    return finish(sum);
  };

  const divide = (left: number, right: number) => (right === 0 ? fail("divide", left / right) : finish(left / right));

  const modulo = (left: number, right: number) => {
    if (right === 0) return fail("divide", Number.NaN);
    return add(left, -finish(right * Math.floor(tidy(left / right))));
  };

  const raise = (base: number, exponent: number) => {
    if (base === 0 && exponent < 0) return fail("divide", Number.POSITIVE_INFINITY);
    if (base < 0 && Number.isFinite(exponent) && !Number.isInteger(exponent)) {
      for (let denominator = 3; denominator < 100; denominator += 2) {
        const numerator = exponent * denominator;
        const whole = Math.round(numerator);
        if (Math.abs(numerator - whole) < 1e-9) return finish((whole % 2 === 0 ? 1 : -1) * Math.pow(-base, exponent));
      }
      return fail("domain", Number.NaN);
    }
    return finish(Math.pow(base, exponent));
  };

  const root = (index: number, radicand: number) => {
    if (index === 0) return fail("domain", Number.NaN);
    if (radicand === 0 && index < 0) return fail("divide", Number.POSITIVE_INFINITY);
    if (index === 2) return radicand < 0 ? fail("domain", Number.NaN) : finish(Math.sqrt(radicand));
    if (index === 3) return finish(Math.cbrt(radicand));
    if (radicand < 0) {
      return Number.isInteger(index) && Math.abs(index) % 2 === 1 ? finish(-Math.pow(-radicand, 1 / index)) : fail("domain", Number.NaN);
    }
    return finish(Math.pow(radicand, 1 / index));
  };

  const factorial = (value: number) => {
    if (!Number.isInteger(value) || value < 0) return fail("domain", Number.NaN);
    if (value > 170) return fail("overflow", Number.POSITIVE_INFINITY);
    let result = 1;
    for (let factor = 2; factor <= value; factor += 1) result *= factor;
    return finish(result);
  };

  const choose = (total: number, picked: number, ordered: boolean) => {
    if (!Number.isInteger(total) || !Number.isInteger(picked) || total < 0 || picked < 0) return fail("domain", Number.NaN);
    if (picked > total) return 0;
    const steps = ordered ? picked : Math.min(picked, total - picked);
    if (steps > (ordered ? 170 : 1100)) return fail("overflow", Number.POSITIVE_INFINITY);
    let result = 1;
    for (let step = 1; step <= steps; step += 1) {
      result = ordered ? result * (total - step + 1) : (result * (total - steps + step)) / step;
      if (!Number.isFinite(result)) return fail("overflow", result);
    }
    return finish(Math.abs(result) < 1e15 ? Math.round(result) : result);
  };

  const trig = (name: "sin" | "cos" | "tan", value: number) => {
    if (!Number.isFinite(value)) return fail("domain", Number.NaN);
    const turn = angle === "deg" ? value % 360 : value;
    const quarters = angle === "deg" ? turn / 90 : turn / (Math.PI / 2);
    const nearest = Math.round(quarters);
    const exact = angle === "deg" ? quarters === nearest : Math.abs(quarters - nearest) <= 1e-13 * Math.abs(nearest);
    if (nearest !== 0 && Math.abs(nearest) < 1e9 && exact) {
      const quadrant = ((nearest % 4) + 4) % 4;
      if (name === "sin") return [0, 1, 0, -1][quadrant];
      if (name === "cos") return [1, 0, -1, 0][quadrant];
      return quadrant % 2 === 0 ? 0 : fail("domain", Number.NaN);
    }
    return finish(Math[name](angle === "deg" ? (turn * Math.PI) / 180 : value));
  };

  const fromRadians = (value: number) => finish(angle === "deg" ? (value * 180) / Math.PI : value);

  const call = (name: string, args: number[]) => {
    if (name === "min" || name === "max") return finish(Math[name](...args));
    if (name === "pow") {
      if (args.length !== 2) throw syntax();
      return raise(args[0], args[1]);
    }
    if (args.length !== 1) throw syntax();
    const [value] = args;
    switch (name) {
      case "sin":
      case "cos":
      case "tan":
        return trig(name, value);
      case "asin":
      case "acos":
        return Math.abs(value) > 1 ? fail("domain", Number.NaN) : fromRadians(Math[name](value));
      case "atan":
        return fromRadians(Math.atan(value));
      case "acosh":
        return value < 1 ? fail("domain", Number.NaN) : finish(Math.acosh(value));
      case "atanh":
        return Math.abs(value) >= 1 ? fail("domain", Number.NaN) : finish(Math.atanh(value));
      case "sqrt":
        return value < 0 ? fail("domain", Number.NaN) : finish(Math.sqrt(value));
      case "ln":
      case "log":
      case "log2":
      case "log10": {
        if (value <= 0) return fail("domain", Number.NaN);
        if (name === "ln") return finish(Math.log(value));
        return finish(name === "log2" ? Math.log2(value) : Math.log10(value));
      }
      case "sinh":
      case "cosh":
      case "tanh":
      case "asinh":
      case "cbrt":
      case "abs":
      case "exp":
      case "floor":
      case "ceil":
      case "round":
      case "sign":
        return finish(Math[name](value));
      default:
        throw syntax();
    }
  };

  const closeGroup = () => {
    if (tokens[at]?.kind === "close") at += 1;
    else if (at < tokens.length) throw syntax();
    depth -= 1;
  };

  const enterGroup = () => {
    depth += 1;
    if (depth > 64) throw syntax();
  };

  const primary = (): number => {
    const token = tokens[at];
    if (!token) throw syntax();
    at += 1;
    if (token.kind === "number") return finish(token.value);
    if (token.kind === "constant") return token.name in vars ? vars[token.name] : token.name === "ans" ? (options.ans ?? 0) : constants[token.name];
    if (token.kind === "open") {
      enterGroup();
      const value = expression();
      closeGroup();
      return value;
    }
    if (token.kind === "function") {
      if (tokens[at]?.kind !== "open") {
        if (at >= tokens.length) throw syntax();
        enterGroup();
        const value = unary();
        depth -= 1;
        return call(token.name, [value]);
      }
      at += 1;
      if (tokens[at]?.kind === "close") throw syntax();
      enterGroup();
      const args = [expression()];
      while (tokens[at]?.kind === "separator") {
        at += 1;
        args.push(expression());
      }
      closeGroup();
      return call(token.name, args);
    }
    throw syntax();
  };

  const postfix = () => {
    let value = primary();
    let last = false;
    for (let token = tokens[at]; token?.kind === "postfix"; token = tokens[at]) {
      at += 1;
      last = token.op === "%";
      if (token.op === "!") value = factorial(value);
      else if (token.op === "%") value = finish(value / 100);
      else if (token.op === "²") value = finish(value * value);
      else if (token.op === "³") value = finish(value * value * value);
      else value = value === 0 ? fail("divide", Number.POSITIVE_INFINITY) : finish(1 / value);
    }
    percent = last;
    return value;
  };

  const power = (): number => {
    const base = postfix();
    const token = tokens[at];
    if (token?.kind !== "binary" || (token.op !== "^" && token.op !== "root")) return base;
    at += 1;
    const exponent = unary();
    percent = false;
    return token.op === "^" ? raise(base, exponent) : root(base, exponent);
  };

  const unary = (): number => {
    const token = tokens[at];
    if (token?.kind === "binary" && (token.op === "+" || token.op === "-")) {
      at += 1;
      const value = unary();
      return token.op === "-" && value !== 0 ? -value : value;
    }
    return power();
  };

  const combination = () => {
    let left = unary();
    for (let token = tokens[at]; token?.kind === "binary" && (token.op === "C" || token.op === "P"); token = tokens[at]) {
      at += 1;
      left = choose(left, unary(), token.op === "P");
      percent = false;
    }
    return left;
  };

  const term = () => {
    let left = combination();
    for (let token = tokens[at]; token; token = tokens[at]) {
      if (token.kind === "binary" && (token.op === "*" || token.op === "/" || token.op === "mod")) {
        at += 1;
        const right = combination();
        left = token.op === "*" ? finish(left * right) : token.op === "/" ? divide(left, right) : modulo(left, right);
      } else if (startsValue(token)) {
        if (token.kind === "number" && tokens[at - 1]?.kind === "number") throw syntax();
        left = finish(left * combination());
      } else break;
      percent = false;
    }
    return left;
  };

  function expression(): number {
    let left = term();
    for (let token = tokens[at]; token?.kind === "binary" && (token.op === "+" || token.op === "-"); token = tokens[at]) {
      at += 1;
      const right = term();
      const amount = percent ? finish(left * right) : right;
      left = add(left, token.op === "+" ? amount : -amount);
      percent = false;
    }
    return left;
  }

  const value = expression();
  if (at < tokens.length) throw syntax();
  return { value, problem: problem as MathProblem | null };
}

export function evaluateMath(expression: string, options: EvalOptions = {}): number {
  return run(expression, options).value;
}

export function calculate(expression: string, options: EvalOptions = {}): Calculation {
  try {
    const { value, problem } = run(expression, options);
    if (problem) return { problem };
    if (Number.isNaN(value)) return { problem: "domain" };
    if (!Number.isFinite(value)) return { problem: "overflow" };
    return { value };
  } catch (error) {
    return { problem: error instanceof MathError ? error.problem : "syntax" };
  }
}

export function tryEvaluateMath(expression: string, options: EvalOptions = {}): number | null {
  return calculate(expression, options).value ?? null;
}
