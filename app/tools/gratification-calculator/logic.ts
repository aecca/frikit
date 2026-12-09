import { cents, familyAllowanceOn, gratificationPayBy, type Health, healthBonus, type Regime, regimeShare } from "~/lib/peru-labor";

export type Half = "july" | "december";

export type Semester = { half: Half; year: number; from: string; to: string; payBy: string };

export function semesterOf(half: Half, year: number): Semester {
  return half === "july"
    ? { half, year, from: `${year}-01-01`, to: `${year}-06-30`, payBy: `${year}-${gratificationPayBy.julyPayBy}` }
    : { half, year, from: `${year}-07-01`, to: `${year}-12-31`, payBy: `${year}-${gratificationPayBy.decemberPayBy}` };
}

export function upcomingSemester(today: string): Semester {
  const year = Number(today.slice(0, 4));
  return [semesterOf("july", year), semesterOf("december", year)].find((semester) => today <= semester.payBy) ?? semesterOf("july", year + 1);
}

export function previousSemester(semester: Semester) {
  return semester.half === "july" ? semesterOf("december", semester.year - 1) : semesterOf("july", semester.year);
}

export function fullMonths(start: string | null, semester: Semester) {
  if (!start || start <= semester.from) return 6;
  if (start > semester.to) return 0;
  const [, month, day] = start.split("-").map(Number);
  const lastMonth = semester.half === "july" ? 6 : 12;
  return Math.max(0, lastMonth - (day === 1 ? month : month + 1) + 1);
}

export type GratificationInput = {
  semester: Semester;
  salary: number;
  family: boolean;
  variable: number;
  months: number;
  regime: Regime;
  health: Health;
};

export function calculateGratification(input: GratificationInput) {
  const allowance = input.family ? familyAllowanceOn(input.semester.payBy) : 0;
  const computable = cents(input.salary + allowance + input.variable);
  const months = Math.min(6, Math.max(0, Math.floor(input.months)));
  const gratification = cents((computable * months * regimeShare[input.regime]) / 6);
  const bonus = cents(gratification * healthBonus[input.health]);
  return { allowance, computable, months, gratification, bonus, total: cents(gratification + bonus) };
}
