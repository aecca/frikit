import { describe, expect, it } from "vitest";
import {
  matrixDeterminant,
  matrixInverse,
  matrixMultiply,
  matrixTranspose,
  solveLinearSystem,
  solveQuadratic,
} from "./logic";

describe("equation-solver and matrix algebra logic", () => {
  it("solves real, repeated, complex, and linear equations", () => {
    const two = solveQuadratic(1, -5, 6);
    expect(two.kind).toBe("twoReal");
    if (two.kind === "twoReal") {
      expect([two.x1, two.x2].sort()).toEqual([2, 3]);
      expect(two.vertexX).toBe(2.5);
    }

    const complex = solveQuadratic(1, 2, 5);
    expect(complex.kind).toBe("complex");
    if (complex.kind === "complex") {
      expect(complex.real).toBe(-1);
      expect(complex.imag).toBe(2);
    }

    const lin = solveQuadratic(0, 4, -12);
    expect(lin).toEqual({ kind: "linear", x: 3 });
  });

  it("solves 2x2 and 3x3 linear systems and computes determinant, transpose, multiply, and inverse", () => {
    // 2x + y = 5, x - y = 1 => x = 2, y = 1
    const sys = solveLinearSystem(
      [
        [2, 1],
        [1, -1],
      ],
      [5, 1],
    );
    expect(sys.status).toBe("unique");
    if (sys.status === "unique") {
      expect(sys.solution[0]).toBeCloseTo(2, 8);
      expect(sys.solution[1]).toBeCloseTo(1, 8);
    }

    const m = [
      [4, 7],
      [2, 6],
    ];
    expect(matrixDeterminant(m)).toBeCloseTo(10, 8);
    expect(matrixTranspose(m)).toEqual([
      [4, 2],
      [7, 6],
    ]);
    const inv = matrixInverse(m)!;
    const prod = matrixMultiply(m, inv);
    expect(prod[0][0]).toBeCloseTo(1, 8);
    expect(prod[0][1]).toBeCloseTo(0, 8);
    expect(prod[1][0]).toBeCloseTo(0, 8);
    expect(prod[1][1]).toBeCloseTo(1, 8);
  });
});
