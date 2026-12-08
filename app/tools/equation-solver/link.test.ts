import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, linkValues, solverFrom, start } from "./link";

describe("equation solver link", () => {
  it("reads back a quadratic", () => {
    const solver = { ...start, qa: "2", qb: "-0.5", qc: "" };
    const written = writeLink(linkFields, linkValues(solver), "es-AR");
    expect(written).toBe("tab=quadratic&a=2&b=-0.5&c=");
    expect(solverFrom(readLink(linkFields, written, "es-AR"))).toEqual(solver);
  });

  it("reads back a 2 × 2 system", () => {
    const solver = {
      ...start,
      tab: "system" as const,
      sysSize: "2" as const,
      sysA: [
        ["1", "1", "-1"],
        ["1", "-1", "2"],
        ["-2", "1", "2"],
      ],
      sysB: ["10", "2", "-3"],
    };
    const written = writeLink(linkFields, linkValues(solver), "en-US");
    expect(written).toBe("tab=system&size=2&sys=1,1,1,-1&rhs=10,2");
    expect(solverFrom(readLink(linkFields, written, "en-US"))).toEqual({
      ...solver,
      sysA: [
        ["1", "1", "-1"],
        ["1", "-1", "2"],
        ["-2", "1", "2"],
      ],
    });
  });

  it("reads back a matrix product and keeps B only when it is used", () => {
    const solver = { ...start, tab: "matrix" as const, matSize: "3" as const, matOp: "mul" as const };
    const written = writeLink(linkFields, linkValues(solver), "en-US");
    expect(written).toBe("tab=matrix&msize=3&op=mul&ma=4,7,0,2,6,1,1,0,3&mb=1,2,0,3,4,1,0,1,2");
    expect(solverFrom(readLink(linkFields, written, "en-US"))).toEqual(solver);
    expect(writeLink(linkFields, linkValues({ ...solver, matOp: "inv" }), "en-US")).not.toContain("mb=");
  });

  it("stores what the solver uses for text it cannot read", () => {
    expect(writeLink(linkFields, { a: "1e2", b: "abc" }, "en-US")).toBe("a=100&b=0");
  });

  it("ignores lists of the wrong length and broken cells", () => {
    expect(readLink(linkFields, "#sys=1,2,3&rhs=1,x&ma=1,2,3,4,5&size=4&op=div", "en-US")).toEqual({});
  });
});
