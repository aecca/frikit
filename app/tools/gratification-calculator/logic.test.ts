import { describe, expect, it } from "vitest";
import { calculateGratification, fullMonths, previousSemester, semesterOf, upcomingSemester } from "./logic";

describe("semesters", () => {
  it("picks the next payment that has not passed", () => {
    expect(upcomingSemester("2026-07-15")).toEqual(semesterOf("july", 2026));
    expect(upcomingSemester("2026-07-16")).toEqual(semesterOf("december", 2026));
    expect(upcomingSemester("2026-12-15")).toEqual(semesterOf("december", 2026));
    expect(upcomingSemester("2026-12-16")).toEqual(semesterOf("july", 2027));
    expect(previousSemester(semesterOf("july", 2027))).toEqual(semesterOf("december", 2026));
    expect(previousSemester(semesterOf("december", 2026))).toEqual(semesterOf("july", 2026));
  });

  it("counts only whole calendar months", () => {
    const july = semesterOf("july", 2026);
    const december = semesterOf("december", 2026);
    expect(fullMonths(null, july)).toBe(6);
    expect(fullMonths("2025-05-10", july)).toBe(6);
    expect(fullMonths("2026-03-01", july)).toBe(4);
    expect(fullMonths("2026-03-15", july)).toBe(3);
    expect(fullMonths("2026-08-01", december)).toBe(5);
    expect(fullMonths("2026-12-01", december)).toBe(1);
    expect(fullMonths("2026-12-02", december)).toBe(0);
    expect(fullMonths("2026-07-02", july)).toBe(0);
  });
});

describe("calculateGratification", () => {
  const semester = semesterOf("july", 2026);

  it("adds the family allowance and the 9 % bonus", () => {
    expect(
      calculateGratification({ semester, salary: 2000, family: true, variable: 0, months: 6, regime: "general", health: "essalud" }),
    ).toEqual({ allowance: 113, computable: 2113, months: 6, gratification: 2113, bonus: 190.17, total: 2303.17 });
  });

  it("halves it in a small company and uses 6.75 % with EPS", () => {
    expect(
      calculateGratification({ semester, salary: 1500, family: false, variable: 300, months: 4, regime: "small", health: "eps" }),
    ).toEqual({ allowance: 0, computable: 1800, months: 4, gratification: 600, bonus: 40.5, total: 640.5 });
  });

  it("uses the minimum wage of October 2026 for the December allowance", () => {
    const result = calculateGratification({ semester: semesterOf("december", 2026), salary: 2000, family: true, variable: 0, months: 6, regime: "general", health: "essalud" });
    expect(result).toMatchObject({ allowance: 123, computable: 2123, gratification: 2123, bonus: 191.07, total: 2314.07 });
  });

  it("gives nothing in a micro company", () => {
    const result = calculateGratification({ semester, salary: 3000, family: true, variable: 0, months: 6, regime: "micro", health: "essalud" });
    expect(result.total).toBe(0);
  });
});
