import { choice, type Field, type Fields, isPlainNumber, plainNumber } from "~/lib/link-state";

export type Tab = "quadratic" | "system" | "matrix";

export type Size = "2" | "3";

export type Operation = "inv" | "trans" | "mul" | "add" | "sub";

export type Grid = string[][];

export type Solver = {
  tab: Tab;
  qa: string;
  qb: string;
  qc: string;
  sysSize: Size;
  sysA: Grid;
  sysB: string[];
  matSize: Size;
  matOp: Operation;
  matA: Grid;
  matB: Grid;
};

export const start: Solver = {
  tab: "quadratic",
  qa: "1",
  qb: "-5",
  qc: "6",
  sysSize: "3",
  sysA: [
    ["2", "1", "-1"],
    ["-3", "-1", "2"],
    ["-2", "1", "2"],
  ],
  sysB: ["8", "-11", "-3"],
  matSize: "2",
  matOp: "inv",
  matA: [
    ["4", "7", "0"],
    ["2", "6", "1"],
    ["1", "0", "3"],
  ],
  matB: [
    ["1", "2", "0"],
    ["3", "4", "1"],
    ["0", "1", "2"],
  ],
};

export type LinkValues = {
  tab: Tab;
  a: string;
  b: string;
  c: string;
  size: Size;
  sys: string[];
  rhs: string[];
  msize: Size;
  op: Operation;
  ma: string[];
  mb: string[];
};

function writeCell(text: string) {
  return text.trim() ? plainNumber(Number(text) || 0) : "";
}

function readCell(text: string) {
  return text === "" || isPlainNumber(text);
}

const coefficient: Field<string> = {
  write: writeCell,
  read: (text) => (readCell(text) ? text : undefined),
};

function cells(counts: number[]): Field<string[]> {
  return {
    write: (values) => {
      const written = values.map(writeCell);
      return written.every((cell) => cell !== undefined) ? written.join(",") : undefined;
    },
    read: (text) => {
      const values = text.split(",");
      return counts.includes(values.length) && values.every(readCell) ? values : undefined;
    },
  };
}

const sizes: Size[] = ["2", "3"];

export const linkFields: Fields<LinkValues> = {
  tab: choice<Tab>(["quadratic", "system", "matrix"]),
  a: coefficient,
  b: coefficient,
  c: coefficient,
  size: choice(sizes),
  sys: cells([4, 9]),
  rhs: cells([2, 3]),
  msize: choice(sizes),
  op: choice<Operation>(["inv", "trans", "mul", "add", "sub"]),
  ma: cells([4, 9]),
  mb: cells([4, 9]),
};

function corner(grid: Grid, size: Size) {
  const n = Number(size);
  return grid.slice(0, n).flatMap((row) => row.slice(0, n));
}

function withCorner(grid: Grid, values: string[] | undefined) {
  if (!values) return grid;
  const n = values.length === 4 ? 2 : 3;
  return grid.map((row, r) => row.map((value, c) => (r < n && c < n ? values[r * n + c] : value)));
}

export function usesB(operation: Operation) {
  return operation === "mul" || operation === "add" || operation === "sub";
}

export function linkValues(solver: Solver): Partial<LinkValues> {
  if (solver.tab === "system") {
    return { tab: solver.tab, size: solver.sysSize, sys: corner(solver.sysA, solver.sysSize), rhs: solver.sysB.slice(0, Number(solver.sysSize)) };
  }
  if (solver.tab === "matrix") {
    return {
      tab: solver.tab,
      msize: solver.matSize,
      op: solver.matOp,
      ma: corner(solver.matA, solver.matSize),
      mb: usesB(solver.matOp) ? corner(solver.matB, solver.matSize) : undefined,
    };
  }
  return { tab: solver.tab, a: solver.qa, b: solver.qb, c: solver.qc };
}

export function solverFrom(found: Partial<LinkValues>): Solver {
  return {
    tab: found.tab ?? start.tab,
    qa: found.a ?? start.qa,
    qb: found.b ?? start.qb,
    qc: found.c ?? start.qc,
    sysSize: found.size ?? start.sysSize,
    sysA: withCorner(start.sysA, found.sys),
    sysB: found.rhs ? start.sysB.map((value, index) => found.rhs?.[index] ?? value) : start.sysB,
    matSize: found.msize ?? start.matSize,
    matOp: found.op ?? start.matOp,
    matA: withCorner(start.matA, found.ma),
    matB: withCorner(start.matB, found.mb),
  };
}
