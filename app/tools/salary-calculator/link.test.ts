import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, linkValues, salaryFrom, startingSalary } from "./link";

describe("salary link", () => {
  it("reads back a salary from Peru with its pension", () => {
    const salary = { ...startingSalary("PE"), gross: "4.250,50", afp: "10,5" };
    const written = writeLink(linkFields, linkValues(salary), "es-AR");
    expect(written).toBe("country=PE&gross=4250.5&pension=afp&afp=10.5");
    expect(salaryFrom(readLink(linkFields, written, "es-AR"), "BR")).toEqual({ ...salary, gross: "4250,5" });
    expect(salaryFrom(readLink(linkFields, written, "en-US"), "BR")).toEqual({ ...salary, gross: "4250.5", afp: "10.5" });
  });

  it("only writes what each country uses", () => {
    expect(writeLink(linkFields, linkValues({ ...startingSalary("PE"), pension: "onp" }), "en-US")).toBe("country=PE&gross=4500&pension=onp");
    expect(writeLink(linkFields, linkValues({ ...startingSalary("MX"), days: "20" }), "en-US")).toMatch(/^country=MX&gross=\d+&days=20$/);
  });

  it("falls back to the given country", () => {
    expect(salaryFrom(readLink(linkFields, "#country=AR&gross=x", "en-US"), "BR")).toEqual(startingSalary("BR"));
  });
});
