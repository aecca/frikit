import { describe, expect, it } from "vitest";
import {
  type Calculator,
  type Context,
  type Key,
  evaluate,
  historyLimit,
  inlineAnswer,
  keyFromKeyboard,
  literal,
  normalizePaste,
  press,
  resultText,
  showResult,
  start,
} from "./logic";

const dot: Context = { decimal: "." };

const named: Record<string, Key> = {
  "=": { kind: "equals" },
  AC: { kind: "clear" },
  "⌫": { kind: "erase" },
  "±": { kind: "sign" },
  ".": { kind: "decimal" },
  EXP: { kind: "exponent" },
  MC: { kind: "memory", action: "clear" },
  MR: { kind: "memory", action: "recall" },
  "M+": { kind: "memory", action: "add" },
  "M−": { kind: "memory", action: "subtract" },
  "←": { kind: "move", step: -1 },
  "→": { kind: "move", step: 1 },
};

function keys(list: string[], state: Calculator = start, context: Context = dot) {
  return list.reduce((current, key) => press(current, named[key] ?? { kind: "piece", text: key }, context), state);
}

function typed(text: string, extra: Partial<Calculator> = {}): Calculator {
  return { ...start, text, caret: text.length, ...extra };
}

function valueOf(state: Calculator, context: Context = dot) {
  return evaluate(state, context.decimal)?.value;
}

describe("scientific calculator keys", () => {
  it("evaluates on = and keeps a history", () => {
    const state = keys(["1", "2", "+", "3", "="]);
    expect(state).toMatchObject({ text: "12+3", done: true });
    expect(valueOf(state)).toBe(15);
    expect(state.history[0]).toEqual({ expression: "12+3", value: 15, angle: "deg" });
  });

  it("closes parentheses when calculating", () => {
    const state = keys(["sin(", "3", "0", "="]);
    expect(state.text).toBe("sin(30)");
    expect(valueOf(state)).toBe(0.5);
  });

  it("goes on from the answer with an operator and starts over with a digit", () => {
    const done = keys(["1", "2", "+", "3", "="]);
    const times = keys(["×", "2", "="], done);
    expect(times.text).toBe("Ans×2");
    expect(valueOf(times)).toBe(30);
    expect(times.history[0].expression).toBe("15×2");
    const next = keys(["7"], done);
    expect(next).toMatchObject({ text: "7", done: false, prior: 15 });
    expect(keys(["²"], done).text).toBe("Ans²");
  });

  it("repeats the last step when = is pressed again on an Ans calculation", () => {
    const state = keys(["5", "=", "+", "2", "=", "="]);
    expect(valueOf(state)).toBe(9);
    expect(state.history.map((entry) => entry.expression)).toEqual(["7+2", "5+2", "5"]);
  });

  it("uses Ans for an operator typed on an empty line", () => {
    const done = keys(["4", "="]);
    expect(keys(["AC", "×", "3"], done).text).toBe("Ans×3");
    expect(keys(["×", "3"]).text).toBe("3");
    expect(keys(["AC", "−", "3"], done).text).toBe("−3");
  });

  it("adds to, subtracts from, recalls and clears the memory", () => {
    const added = keys(["2", "×", "3", "M+"]);
    expect(added).toMatchObject({ memory: 6, done: true });
    const subtracted = keys(["1", "0", "M−"], added);
    expect(subtracted.memory).toBe(-4);
    const recalled = keys(["MR"], subtracted);
    expect(recalled.text).toBe("(−4)");
    expect(valueOf(recalled)).toBe(-4);
    expect(keys(["2", "MR"], { ...start, memory: 5 }).text).toBe("2×5");
    expect(keys(["MC"], subtracted).memory).toBe(0);
    expect(keys(["2", "+", "M+"]).memory).toBe(0);
  });

  it("erases whole functions and moves over them", () => {
    expect(keys(["2", "sin⁻¹(", "⌫"]).text).toBe("2");
    expect(keys(["7", " mod ", "⌫"]).text).toBe("7");
    expect(keys(["1", "2", "⌫"]).text).toBe("1");
    const moved = keys(["sin(", "3", "←", "←"]);
    expect(moved.caret).toBe(0);
    expect(keys(["→"], moved).caret).toBe(4);
    expect(keys(["⌫"], keys(["4", "5", "="])).text).toBe("4");
  });

  it("inserts at the cursor and replaces the selection", () => {
    const state = typed("1+3");
    expect(press(state, { kind: "piece", text: "2" }, { decimal: ".", selection: [1, 1] })).toMatchObject({ text: "12+3", caret: 2 });
    expect(press(state, { kind: "piece", text: "×" }, { decimal: ".", selection: [1, 2] }).text).toBe("1×3");
    expect(press(state, { kind: "erase" }, { decimal: ".", selection: [0, 3] }).text).toBe("");
  });

  it("changes the sign of the number before the cursor", () => {
    const sign = (text: string) => keys(["±"], typed(text)).text;
    expect(sign("")).toBe("−");
    expect(sign("5+3")).toBe("5−3");
    expect(sign("5−3")).toBe("5+3");
    expect(sign("5×3")).toBe("5×−3");
    expect(sign("−3")).toBe("3");
    expect(sign("1E−5")).toBe("−1E−5");
    expect(sign("(2+3)")).toBe("−(2+3)");
    expect(sign("sin(30)")).toBe("−sin(30)");
    expect(sign("2π")).toBe("2(−π)");
    expect(sign("5²")).toBe("−5²");
    expect(keys(["±"], keys(["8", "="])).text).toBe("−Ans");
  });

  it("writes decimals and powers of ten", () => {
    expect(keys(["."]).text).toBe("0.");
    expect(keys(["1", ".", "5", "."]).text).toBe("1.5");
    expect(keys(["."], start, { decimal: "," }).text).toBe("0,");
    const exponent = keys(["3", "EXP", "8"]);
    expect(exponent.text).toBe("3E8");
    expect(valueOf(exponent)).toBe(3e8);
    expect(keys(["EXP"]).text).toBe("1E");
    expect(keys(["π", "EXP"]).text).toBe("π×1E");
    expect(keys(["2", "10^("]).text).toBe("2×10^(");
  });

  it("inserts a random number with three decimals", () => {
    expect(press(start, { kind: "random" }, { decimal: ",", random: 0.4567 }).text).toBe("0,457");
    expect(press(typed("2"), { kind: "random" }, { decimal: ".", random: 0.25 }).text).toBe("2×0.25");
  });

  it("brings back a calculation from the history with its angle unit", () => {
    const entry = { expression: "sin(1)", value: Math.sin(1), angle: "rad" as const };
    const state = press(keys(["4", "="]), { kind: "reuse", entry }, dot);
    expect(state).toMatchObject({ text: "sin(1)", done: true, angle: "rad", prior: 4 });
    expect(valueOf(state)).toBe(Math.sin(1));
  });

  it("recalculates with the other angle unit", () => {
    const state = keys(["sin(", "9", "0", "="]);
    expect(valueOf(state)).toBe(1);
    expect(valueOf({ ...state, angle: "rad" })).toBe(Math.sin(90));
  });

  it("keeps the history short and without repeats", () => {
    let state = start;
    for (let count = 0; count < historyLimit + 5; count += 1) state = keys([String(count), "="], state);
    expect(state.history).toHaveLength(historyLimit);
    expect(keys(["AC", "5", "4", "="], state).history[0].expression).toBe("54");
    expect(keys(["AC", "5", "4", "="], state).history[1].expression).toBe("53");
  });
});

describe("numbers on screen", () => {
  it("writes answers back into expressions", () => {
    expect(inlineAnswer("Ans×2", 15, ".")).toBe("15×2");
    expect(inlineAnswer("2Ans", 3, ".")).toBe("2(3)");
    expect(inlineAnswer("Ans×2", -3, ",")).toBe("(−3)×2");
    expect(inlineAnswer("ans+1", 1e21, ".")).toBe("(1E21)+1");
    expect(literal(0.1 + 0.2, ".")).toBe("0.3");
    expect(literal(-1.5e-7, ",")).toBe("(−1,5E−7)");
  });

  it("rounds to twelve digits and switches to powers of ten for huge or tiny results", () => {
    expect(showResult(0.1 + 0.2, "en-US")).toEqual({ mantissa: "0.3" });
    expect(showResult(2 / 3, "en-US")).toEqual({ mantissa: "0.666666666667" });
    expect(showResult(1234567.891, "es-AR")).toEqual({ mantissa: "1.234.567,891" });
    expect(showResult(-5, "en-US")).toEqual({ mantissa: "−5" });
    expect(showResult(999999999999, "en-US")).toEqual({ mantissa: "999,999,999,999" });
    expect(showResult(1e12, "en-US")).toEqual({ mantissa: "1", exponent: 12 });
    expect(showResult(-1.5e-7, "pt-BR")).toEqual({ mantissa: "−1,5", exponent: -7 });
    expect(showResult(0.000001, "en-US")).toEqual({ mantissa: "0.000001" });
    expect(resultText(1234.5, ",")).toBe("1234,5");
    expect(resultText(-1.5e-7, ".")).toBe("-1.5E-7");
    expect(resultText(2 / 3, ".")).toBe("0.666666666667");
  });
});

describe("typing and pasting", () => {
  it("maps keyboard keys to calculator keys", () => {
    expect(keyFromKeyboard("*", ".", "2")).toEqual({ kind: "piece", text: "×" });
    expect(keyFromKeyboard("/", ".", "2")).toEqual({ kind: "piece", text: "÷" });
    expect(keyFromKeyboard("-", ".", "")).toEqual({ kind: "piece", text: "−" });
    expect(keyFromKeyboard("Enter", ".", "")).toEqual({ kind: "equals" });
    expect(keyFromKeyboard("=", ".", "")).toEqual({ kind: "equals" });
    expect(keyFromKeyboard("Escape", ".", "")).toEqual({ kind: "clear" });
    expect(keyFromKeyboard("Backspace", ".", "")).toEqual({ kind: "erase" });
    expect(keyFromKeyboard(",", ",", "")).toEqual({ kind: "decimal" });
    expect(keyFromKeyboard(",", ".", "")).toEqual({ kind: "piece", text: "," });
    expect(keyFromKeyboard("x", ".", "3")).toEqual({ kind: "piece", text: "×" });
    expect(keyFromKeyboard("x", ".", "e")).toEqual({ kind: "piece", text: "x" });
    expect(keyFromKeyboard("E", ".", "3")).toEqual({ kind: "exponent" });
    expect(keyFromKeyboard("?", ".", "")).toBe("block");
    expect(keyFromKeyboard("ArrowLeft", ".", "")).toBeNull();
  });

  it("cleans pasted calculations", () => {
    expect(normalizePaste("2*3 + 4/2 =", "en-US", ".")).toBe("2×3 + 4÷2");
    expect(normalizePaste("1,234.5 + 1", "en-US", ".")).toBe("1234.5 + 1");
    expect(normalizePaste("1.234,5 - 2", "es-AR", ",")).toBe("1234,5 − 2");
    expect(normalizePaste("1.5e-7", "en-US", ".")).toBe("1.5E−7");
    expect(normalizePaste("3x4", "en-US", ".")).toBe("3×4");
    expect(normalizePaste("2**10", "en-US", ".")).toBe("2^10");
  });
});
