export type QuadraticSolution =
  | { kind: "degenerate"; infinite: boolean }
  | { kind: "linear"; x: number }
  | { kind: "twoReal"; discriminant: number; x1: number; x2: number; vertexX: number; vertexY: number }
  | { kind: "oneReal"; discriminant: 0; x: number; vertexX: number; vertexY: number }
  | { kind: "complex"; discriminant: number; real: number; imag: number; vertexX: number; vertexY: number };

export function solveQuadratic(a: number, b: number, c: number): QuadraticSolution {
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) return { kind: "degenerate", infinite: Math.abs(c) < 1e-12 };
    return { kind: "linear", x: -c / b };
  }
  const disc = b * b - 4 * a * c;
  const vertexX = -b / (2 * a);
  const vertexY = a * vertexX * vertexX + b * vertexX + c;
  if (Math.abs(disc) < 1e-10) {
    return { kind: "oneReal", discriminant: 0, x: vertexX, vertexX, vertexY };
  }
  if (disc > 0) {
    const s = Math.sqrt(disc);
    return {
      kind: "twoReal",
      discriminant: disc,
      x1: (-b + s) / (2 * a),
      x2: (-b - s) / (2 * a),
      vertexX,
      vertexY,
    };
  }
  return {
    kind: "complex",
    discriminant: disc,
    real: vertexX,
    imag: Math.sqrt(-disc) / Math.abs(2 * a),
    vertexX,
    vertexY,
  };
}

export type LinearSystemResult =
  | { status: "unique"; solution: number[]; determinant: number }
  | { status: "singular"; determinant: number };

/** Solves A * x = b via Gaussian elimination with partial pivoting */
export function solveLinearSystem(matrixA: number[][], vectorB: number[]): LinearSystemResult {
  const n = matrixA.length;
  const det = matrixDeterminant(matrixA);
  if (n === 0 || Math.abs(det) < 1e-10) {
    return { status: "singular", determinant: 0 };
  }
  const aug = matrixA.map((row, i) => [...row, vectorB[i]]);

  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[pivot][col])) pivot = r;
    }
    if (Math.abs(aug[pivot][col]) < 1e-12) return { status: "singular", determinant: 0 };
    [aug[col], aug[pivot]] = [aug[pivot], aug[col]];
    const diag = aug[col][col];
    for (let j = col; j <= n; j += 1) aug[col][j] /= diag;
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = aug[r][col];
      for (let j = col; j <= n; j += 1) aug[r][j] -= factor * aug[col][j];
    }
  }

  return {
    status: "unique",
    solution: aug.map((row) => (Math.abs(row[n]) < 1e-12 ? 0 : row[n])),
    determinant: det,
  };
}

export function matrixDeterminant(m: number[][]): number {
  const n = m.length;
  if (n === 0) return 0;
  if (n === 1) return m[0][0];
  if (n === 2) return m[0][0] * m[1][1] - m[0][1] * m[1][0];
  const a = m.map((r) => [...r]);
  let det = 1;
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) {
      if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    }
    if (Math.abs(a[pivot][col]) < 1e-12) return 0;
    if (pivot !== col) {
      [a[col], a[pivot]] = [a[pivot], a[col]];
      det = -det;
    }
    det *= a[col][col];
    for (let r = col + 1; r < n; r += 1) {
      const factor = a[r][col] / a[col][col];
      for (let j = col; j < n; j += 1) a[r][j] -= factor * a[col][j];
    }
  }
  return det;
}

export function matrixTranspose(m: number[][]): number[][] {
  if (m.length === 0) return [];
  return m[0].map((_, c) => m.map((row) => row[c]));
}

export function matrixTrace(m: number[][]): number {
  return m.reduce((sum, row, i) => sum + (row[i] ?? 0), 0);
}

export function matrixAdd(a: number[][], b: number[][], sign: 1 | -1 = 1): number[][] {
  return a.map((row, r) => row.map((v, c) => v + sign * (b[r]?.[c] ?? 0)));
}

export function matrixMultiply(a: number[][], b: number[][]): number[][] {
  const rows = a.length;
  const cols = b[0]?.length ?? 0;
  const inner = b.length;
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      let sum = 0;
      for (let k = 0; k < inner; k += 1) sum += a[r][k] * b[k][c];
      return Math.abs(sum) < 1e-12 ? 0 : sum;
    }),
  );
}

export function matrixInverse(m: number[][]): number[][] | null {
  const n = m.length;
  if (n === 0 || Math.abs(matrixDeterminant(m)) < 1e-10) return null;
  const aug = m.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[pivot][col])) pivot = r;
    }
    if (Math.abs(aug[pivot][col]) < 1e-12) return null;
    [aug[col], aug[pivot]] = [aug[pivot], aug[col]];
    const diag = aug[col][col];
    for (let j = 0; j < 2 * n; j += 1) aug[col][j] /= diag;
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = aug[r][col];
      for (let j = 0; j < 2 * n; j += 1) aug[r][j] -= factor * aug[col][j];
    }
  }
  return aug.map((row) => row.slice(n).map((v) => (Math.abs(v) < 1e-12 ? 0 : v)));
}
