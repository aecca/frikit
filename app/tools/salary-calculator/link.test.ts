import { describe, expect, it } from "vitest";
import { readLink, writeLink } from "~/lib/link-state";
import { linkFields, linkValues, salaryFrom, startingSalaries, startingSalary } from "./link";
import { countries } from "./logic";

describe("salary link", () => {
  it("reads back a salary from Peru with its pension", () => {
    const salary = { ...startingSalary("PE"), gross: "4.250,50", afp: "10,5" };
    const written = writeLink(linkFields, linkValues(salary), "es-AR");
    expect(written).toBe("country=PE&gross=4250.5&pension=afp&afp=10.5");
    expect(salaryFrom(readLink(linkFields, written, "es-AR"), "BR")).toEqual({ ...salary, gross: "4250,5" });
    expect(salaryFrom(readLink(linkFields, written, "en-US"), "BR")).toEqual({ ...salary, gross: "4250.5", afp: "10.5" });
  });

  it("reads back a salary from Argentina with its family", () => {
    const salary = { ...startingSalary("AR"), gross: "3.800.000", spouse: true, children: "2", disabled: "1" };
    const written = writeLink(linkFields, linkValues(salary), "es-AR");
    expect(written).toBe("country=AR&gross=3800000&spouse=1&children=2&disabled=1");
    expect(salaryFrom(readLink(linkFields, written, "es-AR"), "PE")).toEqual({ ...salary, gross: "3800000" });
  });

  it("reads back a salary from Uruguay with its household", () => {
    const salary = { ...startingSalary("UY"), gross: "85.000", spouse: true, children: "2", share: "half" as const, other: "1.500" };
    const written = writeLink(linkFields, linkValues(salary), "es-AR");
    expect(written).toBe("country=UY&gross=85000&spouse=1&children=2&disabled=0&share=half&other=1500");
    expect(salaryFrom(readLink(linkFields, written, "es-AR"), "PE")).toEqual({ ...salary, gross: "85000", other: "1500" });
  });

  it("reads back a salary from Ecuador with its dependents and expenses", () => {
    const salary = { ...startingSalary("EC"), gross: "1,800.50", dependents: "3", expenses: "4,200", disability: true };
    const written = writeLink(linkFields, linkValues(salary), "en-US");
    expect(written).toBe("country=EC&gross=1800.5&dependents=3&expenses=4200&disability=1");
    expect(salaryFrom(readLink(linkFields, written, "en-US"), "PE")).toEqual({ ...salary, gross: "1800.5", expenses: "4200" });
  });

  it("only writes what each country uses", () => {
    expect(writeLink(linkFields, linkValues({ ...startingSalary("PE"), pension: "onp", spouse: true }), "en-US")).toBe("country=PE&gross=4500&pension=onp");
    expect(writeLink(linkFields, linkValues({ ...startingSalary("MX"), days: "20" }), "en-US")).toMatch(/^country=MX&gross=\d+&days=20$/);
    expect(writeLink(linkFields, linkValues(startingSalary("AR")), "en-US")).toBe("country=AR&gross=4000000&spouse=0&children=0&disabled=0");
    expect(writeLink(linkFields, linkValues({ ...startingSalary("UY"), dependents: "2" }), "en-US")).toBe(
      "country=UY&gross=70000&spouse=0&children=0&disabled=0&share=full&other=0",
    );
    expect(writeLink(linkFields, linkValues({ ...startingSalary("EC"), children: "2" }), "en-US")).toBe("country=EC&gross=1500&dependents=0&expenses=0&disability=0");
  });

  it("falls back to the given country", () => {
    expect(salaryFrom(readLink(linkFields, "#country=VE&gross=x", "en-US"), "BR")).toEqual(startingSalary("BR"));
  });

  it("starts every country with its own sample salary", () => {
    expect(Object.keys(startingSalaries)).toEqual([...countries]);
    for (const country of countries) expect(startingSalaries[country]).toEqual(startingSalary(country));
  });
});
