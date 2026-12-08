import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { countryZones as clockZones, legacyNames } from "~/tools/world-clock/zones";
import { byView, chooseView, chosenKey, countIn, countries, countryScript, countryZones, placeTools, views, withVisitorRegion } from "./country";
import { tools } from "./registry";
import type { ToolId, ToolInfo } from "./types";

function countryFor(zone: string | undefined, storage: { getItem: (key: string) => string | null } = { getItem: () => null }) {
  const dataset: Record<string, string> = {};
  const fakeIntl = { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: zone }) }) };
  new Function("Intl", "document", "localStorage", countryScript)(fakeIntl, { documentElement: { dataset } }, storage);
  return dataset.country;
}

function chosen(value: string) {
  return { getItem: (key: string) => (key === chosenKey ? value : null) };
}

function tool(id: ToolId, countries?: ToolInfo["countries"]) {
  return { id, countries } as ToolInfo;
}

describe("country picked by hand", () => {
  test("wins over the time zone", () => {
    expect(countryFor("America/Lima", chosen("MX"))).toBe("MX");
    expect(countryFor("Europe/Madrid", chosen("PE"))).toBe("PE");
    expect(countryFor("America/Lima", chosen("other"))).toBe("other");
    expect(countryFor("America/Lima", chosen("any"))).toBeUndefined();
  });

  test("ignores a value it doesn't know and a storage it can't read", () => {
    expect(countryFor("America/Lima", chosen("XX"))).toBe("PE");
    const blocked = {
      getItem: (): string | null => {
        throw new Error("blocked");
      },
    };
    expect(countryFor("America/Lima", blocked)).toBe("PE");
  });

  test("is saved and shown at once", () => {
    const page = globalThis as { document?: unknown };
    const dataset: Record<string, string> = { country: "PE" };
    const stored = new Map<string, string>();
    const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    page.document = { documentElement: { dataset } };
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { setItem: (key: string, value: string) => stored.set(key, value) },
    });
    try {
      chooseView("MX");
      expect(dataset.country).toBe("MX");
      expect(stored.get(chosenKey)).toBe("MX");
      chooseView("any");
      expect(dataset.country).toBeUndefined();
      expect(stored.get(chosenKey)).toBe("any");
    } finally {
      delete page.document;
      if (before) Object.defineProperty(globalThis, "localStorage", before);
      else Reflect.deleteProperty(globalThis, "localStorage");
    }
  });
});

describe("country from the time zone", () => {
  test("names the country of every zone it knows, old spellings included", () => {
    expect(countryFor("America/Lima")).toBe("PE");
    expect(countryFor("America/Buenos_Aires")).toBe("AR");
    expect(countryFor("America/Argentina/Ushuaia")).toBe("AR");
    expect(countryFor("America/Tijuana")).toBe("MX");
    expect(countryFor("America/Manaus")).toBe("BR");
    expect(countryFor("Pacific/Easter")).toBe("CL");
    expect(countryFor("Pacific/Galapagos")).toBe("EC");
  });

  test("puts the rest of the world in one place and leaves unclear zones alone", () => {
    expect(countryFor("Europe/Madrid")).toBe("other");
    expect(countryFor("America/New_York")).toBe("other");
    expect(countryFor("America/La_Paz")).toBe("other");
    expect(countryFor("UTC")).toBeUndefined();
    expect(countryFor("Etc/GMT+5")).toBeUndefined();
    expect(countryFor(undefined)).toBeUndefined();
  });

  test("knows the same zones as the world clock", () => {
    for (const country of countries) {
      const current = clockZones[country];
      const old = Object.entries(legacyNames).flatMap(([name, zone]) => (current.includes(zone) ? [name] : []));
      expect([...countryZones[country]].sort()).toEqual([...current, ...old].sort());
    }
  });

  test("tools that ask for a country start from the visitor's", () => {
    const page = globalThis as { document?: unknown };
    page.document = { documentElement: { dataset: { country: "MX" } } };
    try {
      expect(withVisitorRegion(["es-ES", "es"])).toEqual(["und-MX", "es-ES", "es"]);
      expect(new Intl.Locale("und-MX").region).toBe("MX");
      page.document = { documentElement: { dataset: { country: "other" } } };
      expect(withVisitorRegion(["es-ES"])).toEqual(["es-ES"]);
    } finally {
      delete page.document;
    }
  });

  test("every place it can land has a rule that hides the rest", () => {
    const css = readFileSync(new URL("../app.css", import.meta.url), "utf8");
    expect(css).toContain('html:not([data-country]) [data-in]:not([data-in~="any"])');
    for (const view of views.filter((view) => view !== "any")) {
      expect(css).toContain(`html[data-country="${view}"] [data-in]:not([data-in~="${view}"])`);
    }
  });
});

describe("lists by country", () => {
  const list = [
    tool("cuit", ["AR"]),
    tool("ruc", ["PE"]),
    tool("cv-builder"),
    tool("salary-calculator", ["PE", "MX"]),
    tool("invoice-generator"),
    tool("number-to-words"),
  ];

  test("each country gets its own first places", () => {
    const placed = placeTools(list, 3);
    const seenIn = (view: string) => placed.filter((item) => !item.in || item.in.split(" ").includes(view)).map((item) => item.tool.id);
    expect(seenIn("any")).toEqual(["cuit", "ruc", "cv-builder"]);
    expect(seenIn("PE")).toEqual(["ruc", "cv-builder", "salary-calculator"]);
    expect(seenIn("AR")).toEqual(["cuit", "cv-builder", "invoice-generator"]);
    expect(seenIn("MX")).toEqual(["cv-builder", "salary-calculator", "invoice-generator"]);
    expect(seenIn("other")).toEqual(["cv-builder", "invoice-generator", "number-to-words"]);
  });

  test("tools for everyone carry no mark in a full list", () => {
    const placed = placeTools(list);
    expect(placed.find((item) => item.tool.id === "cv-builder")?.in).toBeUndefined();
    expect(placed.find((item) => item.tool.id === "ruc")?.in).toBe("any PE");
  });

  test("counts are grouped so each country reads its own number", () => {
    const counts = byView((view) => countIn(list, view));
    const read = (view: string) => counts.find((item) => !item.in || item.in.split(" ").includes(view))?.value;
    expect(read("any")).toBe(6);
    expect(read("PE")).toBe(5);
    expect(read("AR")).toBe(4);
    expect(read("UY")).toBe(3);
    expect(read("other")).toBe(3);
    expect(counts.filter((item) => item.in?.split(" ").includes("UY"))).toHaveLength(1);
  });

  test("tools of one country are marked", () => {
    const marked = tools.filter((item) => item.countries).map((item) => item.id);
    expect(marked).toEqual(expect.arrayContaining(["ruc", "cuit", "curp", "cpf", "nit", "rut", "salary-calculator"]));
    expect(marked).not.toContain("vat-calculator");
  });
});
