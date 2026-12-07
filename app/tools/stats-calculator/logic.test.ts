import { describe, expect, it } from "vitest";
import { studentCritical, studentTwoTailed } from "./distribution";
import { readPairs, readSeries, type Regression, regress, summarize } from "./logic";

function fitted(points: { x: number; y: number }[]) {
  const result = regress(points);
  if (typeof result === "string") throw new Error(result);
  return result as Regression;
}

const points = (xs: number[], ys: number[]) => xs.map((x, i) => ({ x, y: ys[i] }));

describe("reading values", () => {
  it("reads decimal commas instead of splitting them", () => {
    expect(readSeries("12,5 13,2 14,8 15,1 16,4", "es-PE").values).toEqual([12.5, 13.2, 14.8, 15.1, 16.4]);
    expect(readSeries("14, 18, 19, 21", "es-PE").values).toEqual([14, 18, 19, 21]);
    expect(readSeries("12 abc 13", "es-PE").invalid).toEqual(["abc"]);
  });

  it("reads pairs written with decimal commas and reports lines it skips", () => {
    expect(readPairs("1,5; 2,8\n2,5; 4,9\n3,5; 7,2\n4,5; 8,9", "es-PE").points).toEqual(points([1.5, 2.5, 3.5, 4.5], [2.8, 4.9, 7.2, 8.9]));
    expect(readPairs("1, 2.8\n2, 4.9", "es-PE").points).toEqual(points([1, 2], [2.8, 4.9]));
    expect(readPairs("x\ty\n1\t2\n3\n4\t5\t6\n7\t8", "es-PE")).toEqual({ points: points([1, 7], [2, 8]), skipped: [3, 4] });
  });
});

describe("descriptive statistics, checked against pandas", () => {
  it("matches the sample, population and shape measures of the default data", () => {
    const stats = summarize([14, 18, 19, 21, 21, 24, 26, 27, 29, 31, 35, 38, 42])!;
    expect(stats.count).toBe(13);
    expect(stats.sum).toBe(345);
    expect(stats.mean).toBeCloseTo(26.53846153846154, 12);
    expect(stats.median).toBe(26);
    expect(stats.modes).toEqual([21]);
    expect(stats.q1).toBe(21);
    expect(stats.q3).toBe(31);
    expect(stats.range).toBe(28);
    expect(stats.varianceSample).toBeCloseTo(68.6025641025641, 10);
    expect(stats.variancePopulation).toBeCloseTo(63.32544378698224, 10);
    expect(stats.stdSample).toBeCloseTo(8.282666485049612, 10);
    expect(stats.stdPopulation).toBeCloseTo(7.957728557005588, 10);
    expect(stats.standardError).toBeCloseTo(2.2971983622625745, 10);
    expect(stats.skewness).toBeCloseTo(0.43905347809266343, 10);
    expect(stats.kurtosis).toBeCloseTo(-0.5537789009974179, 10);
    expect(stats.bins).toEqual([
      { start: 10, end: 20, count: 3 },
      { start: 20, end: 30, count: 6 },
      { start: 30, end: 40, count: 3 },
      { start: 40, end: 50, count: 1 },
    ]);
  });

  it("matches decimal and skewed data", () => {
    const small = summarize([12.5, 13.2, 14.8, 15.1, 16.4])!;
    expect(small.mean).toBeCloseTo(14.4, 12);
    expect(small.varianceSample).toBeCloseTo(2.425, 10);
    expect(small.skewness).toBeCloseTo(-0.01986065873406337, 10);
    expect(small.kurtosis).toBeCloseTo(-1.3316186629822537, 10);
    expect(small.modes).toEqual([]);

    const skewed = summarize([2, 3, 3, 4, 7, 9, 15, 22, 40])!;
    expect(skewed.stdSample).toBeCloseTo(12.509996003196804, 10);
    expect(skewed.skewness).toBeCloseTo(1.7328361017051623, 10);
    expect(skewed.kurtosis).toBeCloseTo(2.865019984455727, 10);
    expect(skewed.q1).toBe(3);
    expect(skewed.q3).toBe(15);
  });

  it("leaves out what needs more data or some spread, like Excel's #DIV/0!", () => {
    const one = summarize([5])!;
    expect(one.varianceSample).toBeNull();
    expect(one.stdSample).toBeNull();
    expect(one.variancePopulation).toBe(0);
    expect(one.skewness).toBeNull();
    const flat = summarize([0.1, 0.1, 0.1, 0.1])!;
    expect(flat.mean).toBe(0.1);
    expect(flat.stdSample).toBe(0);
    expect(flat.skewness).toBeNull();
    expect(flat.kurtosis).toBeNull();
    expect(flat.modes).toEqual([0.1]);
    expect(flat.bins).toEqual([{ start: 0.1, end: 0.1, count: 4 }]);
    expect(summarize([1, 2, 3])!.kurtosis).toBeNull();
    expect(summarize([])).toBeNull();
  });
});

describe("Student's t distribution", () => {
  it("gives the textbook critical values", () => {
    expect(studentCritical(0.05, 1)).toBeCloseTo(12.706204736, 6);
    expect(studentCritical(0.05, 5)).toBeCloseTo(2.570581836, 7);
    expect(studentCritical(0.05, 10)).toBeCloseTo(2.228138852, 7);
    expect(studentCritical(0.05, 30)).toBeCloseTo(2.042272456, 7);
  });

  it("gives two-tailed p-values", () => {
    expect(studentTwoTailed(2, 10)).toBeCloseTo(0.07338803477, 9);
    expect(studentTwoTailed(1, 3)).toBeCloseTo(0.39100221896, 9);
    expect(studentTwoTailed(0, 7)).toBeCloseTo(1, 12);
  });
});

describe("linear regression, checked against numpy least squares", () => {
  it("matches Excel's regression output for the default data", () => {
    const fit = fitted(points([1, 2, 3, 4, 5, 6, 7], [2.8, 4.9, 7.2, 8.9, 11.4, 13.1, 15.2]));
    expect(fit.slope.value).toBeCloseTo(2.0642857142857145, 12);
    expect(fit.intercept.value).toBeCloseTo(0.8142857142857147, 12);
    expect(fit.slope.standardError).toBeCloseTo(0.03365491139825641, 12);
    expect(fit.intercept.standardError).toBeCloseTo(0.15050933932646765, 12);
    expect(fit.slope.t).toBeCloseTo(61.33683401682231, 9);
    expect(fit.intercept.t).toBeCloseTo(5.410200575789249, 10);
    expect(fit.intercept.p).toBeCloseTo(0.00291809887168315, 10);
    expect(fit.slope.p).toBeCloseTo(2.1800240501690382e-8, 12);
    expect(fit.intercept.low).toBeCloseTo(0.4273891405194967, 8);
    expect(fit.intercept.high).toBeCloseTo(1.2011822880519327, 8);
    expect(fit.slope.low).toBeCloseTo(1.977773010365412, 8);
    expect(fit.slope.high).toBeCloseTo(2.150798418206017, 8);
    expect(fit.r).toBeCloseTo(0.9993361580766944, 12);
    expect(fit.r2).toBeCloseTo(0.9986727568394873, 12);
    expect(fit.adjustedR2).toBeCloseTo(0.9984073082073848, 12);
    expect(fit.standardError).toBeCloseTo(0.17808505191139906, 12);
    expect(fit.f).toBeCloseTo(3762.2072072071815, 6);
    expect(fit.residuals.map((r) => r.residual)).toEqual(
      [-0.078571428571, -0.042857142857, 0.192857142857, -0.171428571429, 0.264285714286, -0.1, -0.064285714286].map((v) => expect.closeTo(v, 10)),
    );
  });

  it("matches decimal-comma data and a falling trend", () => {
    const small = fitted(readPairs("1,5; 2,8\n2,5; 4,9\n3,5; 7,2\n4,5; 8,9", "es-PE").points);
    expect(small.slope.value).toBeCloseTo(2.06, 12);
    expect(small.intercept.value).toBeCloseTo(-0.23, 12);
    expect(small.intercept.p).toBeCloseTo(0.48634603184390834, 9);
    expect(small.slope.p).toBeCloseTo(0.0016923667637614992, 10);
    expect(small.adjustedR2).toBeCloseTo(0.9949271958666042, 12);

    const falling = fitted(points([10, 20, 30, 40, 50, 60, 70, 80], [52, 47, 49, 38, 41, 33, 30, 24]));
    expect(falling.slope.value).toBeCloseTo(-0.3880952380952378, 12);
    expect(falling.slope.t).toBeCloseTo(-8.995599601068353, 9);
    expect(falling.slope.p).toBeCloseTo(0.00010556208016587743, 10);
    expect(falling.intercept.p).toBeCloseTo(2.119184209226077e-7, 12);
    expect(falling.r).toBeCloseTo(-0.9648687231048363, 12);
    expect(falling.slope.low).toBeCloseTo(-0.4936618350517506, 8);
    expect(falling.slope.high).toBeCloseTo(-0.28252864113872506, 8);
  });

  it("can't give r or R² when every y is the same", () => {
    const flat = fitted(points([1, 2, 3, 4], [5, 5, 5, 5]));
    expect(flat.flatY).toBe(true);
    expect(flat.slope.value).toBe(0);
    expect(flat.intercept.value).toBe(5);
    expect(flat.r).toBeNull();
    expect(flat.r2).toBeNull();
    expect(flat.slope.t).toBeNull();
    expect(flat.slope.p).toBeNull();
    expect(flat.f).toBeNull();
  });

  it("handles exact fits, two points and vertical data", () => {
    const exact = fitted(points([1, 2, 3, 4, 5], [3, 5, 7, 9, 11]));
    expect(exact.exact).toBe(true);
    expect(exact.r2).toBe(1);
    expect(exact.slope.standardError).toBe(0);
    expect(exact.slope.t).toBeNull();
    const two = fitted(points([1, 2], [3, 7]));
    expect(two.slope.value).toBe(4);
    expect(two.standardError).toBeNull();
    expect(two.adjustedR2).toBeNull();
    expect(regress(points([2, 2, 2], [1, 2, 3]))).toBe("flatX");
    expect(regress(points([1], [1]))).toBe("count");
  });
});
