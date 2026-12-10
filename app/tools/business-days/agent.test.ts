import { describe, expect, it } from "vitest";
import { agentTools } from "./agent";

const [count, add] = agentTools("es");
const signal = new AbortController().signal;

describe("count_business_days", () => {
  it("is a read-only tool with the page's options", () => {
    expect(count.name).toBe("count_business_days");
    expect(count.readOnly).toBe(true);
    expect(count.input).toMatchObject({
      required: ["from", "to"],
      properties: {
        country: { enum: ["ar", "br", "cl", "co", "ec", "mx", "pe", "uy"] },
        saturdays: { type: "boolean", default: false },
        skipOptionalDaysOff: { type: "boolean", default: false },
      },
    });
  });

  it("counts both dates and lists the holidays it skipped, named in the page's language", () => {
    expect(count.run({ country: "pe", from: "2025-12-01", to: "2025-12-31" }, signal)).toEqual({
      country: "pe",
      from: "2025-12-01",
      to: "2025-12-31",
      businessDays: 20,
      totalDays: 31,
      weekendDays: 8,
      holidayDays: 3,
      optionalDaysOff: 0,
      holidays: [
        { date: "2025-12-08", name: "Inmaculada Concepción" },
        { date: "2025-12-09", name: "Batalla de Ayacucho" },
        { date: "2025-12-25", name: "Navidad" },
      ],
      verified: true,
      source: "https://www.gob.pe/feriados",
    });
  });

  it("takes the dates in either order and uses every option", () => {
    expect(count.run({ country: "pe", from: "2025-12-31", to: "2025-12-01", saturdays: true }, signal)).toMatchObject({
      from: "2025-12-01",
      to: "2025-12-31",
      businessDays: 24,
      weekendDays: 4,
    });
    expect(
      count.run({ country: "pe", from: "2025-12-22", to: "2025-12-26", skipOptionalDaysOff: true }, signal),
    ).toMatchObject({
      businessDays: 3,
      optionalDaysOff: 1,
      holidays: [
        { date: "2025-12-25", name: "Navidad" },
        { date: "2025-12-26", name: "Día no laborable del sector público", optional: true },
      ],
    });
  });

  it("ignores optional days off where a country has none, and says when years weren't checked", () => {
    expect(count.run({ country: "mx", from: "2026-11-16", to: "2026-11-16", skipOptionalDaysOff: true }, signal)).toMatchObject({
      businessDays: 0,
      holidayDays: 1,
      optionalDaysOff: 0,
    });
    expect(count.run({ country: "pe", from: "2030-01-01", to: "2030-01-31" }, signal)).toMatchObject({ verified: false });
  });

  it("uses the country of the browser's language when none is given", () => {
    expect(count.run({ from: "2026-07-28", to: "2026-07-28" }, signal)).toMatchObject({ country: "pe", holidayDays: 1 });
    expect(agentTools("pt")[0].run({ from: "2026-07-28", to: "2026-07-28" }, signal)).toMatchObject({
      country: "br",
      businessDays: 1,
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(count.run({ from: "2026-12-01" }, signal)).toEqual({ error: "Send to as a date like 2026-12-31." });
    expect(count.run({ from: "01/12/2026", to: "2026-12-31" }, signal)).toEqual({ error: expect.stringContaining("YYYY-MM-DD") });
    expect(count.run({ from: "2026-02-30", to: "2026-12-31" }, signal)).toHaveProperty("error");
    expect(count.run({ from: "1899-12-31", to: "2026-12-31" }, signal)).toHaveProperty("error");
    expect(count.run({ country: "py", from: "2026-12-01", to: "2026-12-31" }, signal)).toEqual({
      error: "Set country to one of ar, br, cl, co, ec, mx, pe, uy, or leave it out.",
    });
    expect(count.run({ from: "2026-12-01", to: "2026-12-31", saturdays: "no" }, signal)).toEqual({
      error: "Set saturdays to true or false, or leave it out.",
    });
  });
});

describe("add_business_days", () => {
  it("is a read-only tool with the page's options", () => {
    expect(add.name).toBe("add_business_days");
    expect(add.readOnly).toBe(true);
    expect(add.input).toMatchObject({
      required: ["start", "days"],
      properties: { days: { type: "integer", minimum: 1, maximum: 20000 }, direction: { enum: ["after", "before"] } },
    });
  });

  it("finds the deadline without counting the start date", () => {
    expect(add.run({ country: "pe", start: "2026-12-04", days: 10 }, signal)).toEqual({
      country: "pe",
      date: "2026-12-22",
      dateText: "Martes, 22 de diciembre de 2026",
      totalDays: 18,
      weekendDays: 6,
      holidayDays: 2,
      optionalDaysOff: 0,
      holidays: [
        { date: "2026-12-08", name: "Inmaculada Concepción" },
        { date: "2026-12-09", name: "Batalla de Ayacucho" },
      ],
      verified: true,
      source: "https://www.gob.pe/feriados",
    });
  });

  it("goes back in time and counts Saturdays when asked", () => {
    expect(add.run({ country: "mx", start: "2026-11-18", days: 3, direction: "before" }, signal)).toMatchObject({
      date: "2026-11-12",
      holidays: [{ date: "2026-11-16", name: "Día de la Revolución" }],
    });
    expect(add.run({ country: "co", start: "2026-01-09", days: 1 }, signal)).toMatchObject({
      date: "2026-01-13",
      holidays: [{ date: "2026-01-12", name: "Día de los Reyes Magos", movedFrom: "2026-01-06" }],
    });
    expect(agentTools("en")[1].run({ country: "br", start: "2026-12-04", days: 1, saturdays: true }, signal)).toMatchObject({
      date: "2026-12-05",
      dateText: "Saturday, December 5, 2026",
    });
  });

  it("explains what to fix when the input is wrong", () => {
    expect(add.run({ start: "2026-12-04", days: 0 }, signal)).toEqual({ error: "Send days as a whole number from 1 to 20000." });
    expect(add.run({ start: "2026-12-04", days: 2.5 }, signal)).toHaveProperty("error");
    expect(add.run({ start: "2026-12-04", days: "10" }, signal)).toHaveProperty("error");
    expect(add.run({ days: 10 }, signal)).toEqual({ error: "Send start as a date like 2026-12-31." });
    expect(add.run({ start: "2026-12-04", days: 10, direction: "later" }, signal)).toEqual({
      error: "Set direction to after or before.",
    });
  });
});
