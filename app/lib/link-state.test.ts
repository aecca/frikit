import { describe, expect, it } from "vitest";
import { choice, day, type Fields, flag, isDay, linkFragment, numberText, plainNumber, readLink, shortText, writeLink } from "./link-state";

type Sample = { mode: "add" | "remove"; amount: string; rate: string; on: boolean; from: string; note: string };

const fields: Fields<Sample> = {
  mode: choice(["add", "remove"]),
  amount: numberText(),
  rate: numberText((text, locale) => {
    const value = Number(text.replace(",", "."));
    return text && locale && Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
  }),
  on: flag,
  from: day,
  note: shortText(12, (text) => !text.includes("!")),
};

const sample: Sample = { mode: "remove", amount: "1234.5", rate: "18", on: true, from: "2026-02-28", note: "x + y = 2" };

describe("writeLink", () => {
  it("writes keys in field order with readable values", () => {
    expect(writeLink(fields, sample, "en-US")).toBe("mode=remove&amount=1234.5&rate=18&on=1&from=2026-02-28&note=x+%2B+y+%3D+2");
  });

  it("stores numbers without grouping and with a decimal point", () => {
    expect(writeLink(fields, { amount: "1.234,5" }, "es-AR")).toBe("amount=1234.5");
    expect(writeLink(fields, { amount: "1,234.5" }, "en-US")).toBe("amount=1234.5");
    expect(writeLink(fields, { amount: "1.234" }, "pt-BR")).toBe("amount=1234");
    expect(writeLink(fields, { amount: "1.234" }, "es-419")).toBe("amount=1.234");
  });

  it("keeps empty texts and skips values it cannot store", () => {
    expect(writeLink(fields, { amount: "", note: "" }, "en-US")).toBe("amount=&note=");
    expect(writeLink(fields, { amount: "abc", rate: "120", from: "2026-02-30", note: "hello!" }, "en-US")).toBe("");
  });

  it("escapes characters that would break the fragment", () => {
    const note = "a&b=c#d(e)";
    const written = writeLink(fields, { note }, "en-US");
    expect(written).toBe("note=a%26b%3Dc%23d%28e%29");
    expect(new URLSearchParams(written).get("note")).toBe(note);
  });
});

describe("readLink", () => {
  it("reads back what it wrote", () => {
    for (const locale of ["es-AR", "es-419", "pt-BR", "en-US"]) {
      const written = writeLink(fields, sample, locale);
      const read = readLink(fields, `#${written}`, locale);
      expect(writeLink(fields, read, locale)).toBe(written);
      expect(Object.keys(read)).toEqual(Object.keys(sample));
    }
  });

  it("shows numbers with the reader's decimal mark", () => {
    expect(readLink(fields, "#amount=1234.5", "es-AR").amount).toBe("1234,5");
    expect(readLink(fields, "#amount=1234.5", "en-US").amount).toBe("1234.5");
    expect(readLink(fields, "#amount=1.234", "es-AR").amount).toBe("1,234");
    expect(readLink(fields, "#amount=1.234", "en-US").amount).toBe("1.234");
    expect(readLink(fields, "#amount=-3", "pt-BR").amount).toBe("-3");
  });

  it("ignores unknown keys and values that do not pass the field's check", () => {
    expect(readLink(fields, "#saved", "en-US")).toEqual({});
    expect(readLink(fields, "", "en-US")).toEqual({});
    expect(
      readLink(fields, "#mode=sideways&amount=1e3&rate=150&on=yes&from=2026-13-01&note=way+too+long+here&other=1", "en-US"),
    ).toEqual({});
    expect(readLink(fields, "#amount=1,5&rate=1.234.5&note=hi!", "es-AR")).toEqual({});
    expect(readLink(fields, "#amount=%E0%A4%A&mode=add", "en-US")).toEqual({ mode: "add" });
  });

  it("accepts empty texts", () => {
    expect(readLink(fields, "#amount=&from=&note=", "en-US")).toEqual({ amount: "", from: "", note: "" });
  });
});

describe("linkFragment", () => {
  const defaults: Partial<Sample> = { mode: "add", amount: "100" };

  it("is empty while every value is the default", () => {
    expect(linkFragment(fields, { mode: "add", amount: "100" }, defaults, "en-US")).toBe("");
    expect(linkFragment(fields, { mode: "add", amount: "100,0" }, defaults, "es-AR")).toBe("");
    expect(linkFragment(fields, {}, {}, "en-US")).toBe("");
  });

  it("holds every value once one of them changes", () => {
    expect(linkFragment(fields, { mode: "add", amount: "250" }, defaults, "en-US")).toBe("#mode=add&amount=250");
    expect(linkFragment(fields, { mode: "remove", amount: "100" }, defaults, "en-US")).toBe("#mode=remove&amount=100");
  });
});

describe("helpers", () => {
  it("writes plain numbers only", () => {
    expect(plainNumber(0.1 + 0.2)).toBe("0.30000000000000004");
    expect(plainNumber(-0)).toBe("0");
    expect(plainNumber(1e21)).toBeUndefined();
    expect(plainNumber(1e-7)).toBeUndefined();
  });

  it("checks calendar days", () => {
    expect(isDay("2024-02-29")).toBe(true);
    expect(isDay("2025-02-29")).toBe(false);
    expect(isDay("2025-1-01")).toBe(false);
    expect(isDay("0050-01-01")).toBe(false);
  });
});
