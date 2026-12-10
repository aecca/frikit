import { describe, expect, it } from "vitest";
import { langs } from "~/lib/paths";
import { isoDate } from "./calendar";
import { type Country, countries, holidaysOf, optionalDaysOf } from "./logic";

function dates(country: Country, year: number) {
  return [...new Set(holidaysOf(country, year).map((holiday) => isoDate(holiday.day)))];
}

function optionalDates(country: Country, year: number) {
  return optionalDaysOf(country, year).map((holiday) => isoDate(holiday.day));
}

function nameOn(country: Country, date: string) {
  return holidaysOf(country, Number(date.slice(0, 4)))
    .filter((holiday) => isoDate(holiday.day) === date)
    .map((holiday) => holiday.name.es);
}

function optionalNamesOn(country: Country, date: string) {
  return optionalDaysOf(country, Number(date.slice(0, 4)))
    .filter((holiday) => isoDate(holiday.day) === date)
    .map((holiday) => holiday.name.es);
}

function on(year: number, days: string[]) {
  return days.map((day) => `${year}-${day}`);
}

describe("every country", () => {
  it("names each holiday in every language", () => {
    for (const country of countries) {
      for (const year of [2025, 2026, 2027]) {
        for (const holiday of [...holidaysOf(country, year), ...optionalDaysOf(country, year)]) {
          for (const lang of langs) expect(holiday.name[lang].trim()).not.toBe("");
        }
      }
    }
  });
});

describe("Perú", () => {
  it("matches the feriados of Decreto Legislativo 713 for 2025, 2026 and 2027", () => {
    expect(dates("pe", 2025)).toEqual(
      on(2025, ["01-01", "04-17", "04-18", "05-01", "06-07", "06-29", "07-23", "07-28", "07-29", "08-06", "08-30", "10-08", "11-01", "12-08", "12-09", "12-25"]),
    );
    expect(dates("pe", 2026)).toEqual(
      on(2026, ["01-01", "04-02", "04-03", "05-01", "06-07", "06-29", "07-23", "07-28", "07-29", "08-06", "08-30", "10-08", "11-01", "12-08", "12-09", "12-25"]),
    );
    expect(dates("pe", 2027)).toEqual(
      on(2027, ["01-01", "03-25", "03-26", "05-01", "06-07", "06-29", "07-23", "07-28", "07-29", "08-06", "08-30", "10-08", "11-01", "12-08", "12-09", "12-25"]),
    );
    expect(nameOn("pe", "2026-06-07")).toEqual(["Batalla de Arica y Día de la Bandera"]);
  });

  it("adds each recent feriado from the year its law took effect", () => {
    expect(dates("pe", 2023)).toContain("2023-07-23");
    expect(dates("pe", 2023)).not.toContain("2023-06-07");
    expect(dates("pe", 2021)).not.toContain("2021-08-06");
    expect(dates("pe", 2021)).not.toContain("2021-12-09");
    expect(dates("pe", 2022)).toContain("2022-12-09");
  });

  it("keeps the public-sector days off of DS 042-2025-PCM and DS 075-2026-PCM apart", () => {
    expect(optionalDates("pe", 2025)).toEqual(["2025-05-02", "2025-12-26"]);
    expect(optionalDates("pe", 2026)).toEqual(["2026-01-02", "2026-07-27"]);
  });
});

describe("México", () => {
  it("matches article 74 of the Ley Federal del Trabajo for 2025, 2026 and 2027", () => {
    expect(dates("mx", 2025)).toEqual(on(2025, ["01-01", "02-03", "03-17", "05-01", "09-16", "11-17", "12-25"]));
    expect(dates("mx", 2026)).toEqual(on(2026, ["01-01", "02-02", "03-16", "05-01", "09-16", "11-16", "12-25"]));
    expect(dates("mx", 2027)).toEqual(on(2027, ["01-01", "02-01", "03-15", "05-01", "09-16", "11-15", "12-25"]));
  });

  it("adds 1 October only when a new president takes office", () => {
    expect(dates("mx", 2024)).toContain("2024-10-01");
    expect(dates("mx", 2030)).toContain("2030-10-01");
    expect(dates("mx", 2028)).not.toContain("2028-10-01");
  });
});

describe("Colombia", () => {
  it("matches the official 2026 calendar, with the new 9 July holiday on Monday 13 July", () => {
    expect(dates("co", 2026)).toEqual(
      on(2026, ["01-01", "01-12", "03-23", "04-02", "04-03", "05-01", "05-18", "06-08", "06-15", "06-29", "07-13", "07-20", "08-07", "08-17", "10-12", "11-02", "11-16", "12-08", "12-25"]),
    );
  });

  it("follows Ley 51 de 1983 for 2025 and 2027", () => {
    expect(dates("co", 2025)).toEqual(
      on(2025, ["01-01", "01-06", "03-24", "04-17", "04-18", "05-01", "06-02", "06-23", "06-30", "07-20", "08-07", "08-18", "10-13", "11-03", "11-17", "12-08", "12-25"]),
    );
    expect(dates("co", 2027)).toEqual(
      on(2027, ["01-01", "01-11", "03-22", "03-25", "03-26", "05-01", "05-10", "05-31", "06-07", "07-05", "07-12", "07-20", "08-07", "08-16", "10-18", "11-01", "11-15", "12-08", "12-25"]),
    );
  });

  it("puts two holidays on the same Monday when both move there", () => {
    expect(nameOn("co", "2025-06-30")).toEqual(["Sagrado Corazón de Jesús", "San Pedro y San Pablo"]);
  });

  it("leaves a holiday that already falls on a Monday where it is", () => {
    const epiphany = holidaysOf("co", 2025).find((holiday) => holiday.name.es === "Día de los Reyes Magos");
    expect(epiphany && isoDate(epiphany.day)).toBe("2025-01-06");
    expect(epiphany?.movedFrom).toBeUndefined();
  });
});

describe("Argentina", () => {
  it("matches the official 2025 list, with 12 October moved to Friday 10 October", () => {
    expect(dates("ar", 2025)).toEqual(
      on(2025, ["01-01", "03-03", "03-04", "03-24", "04-02", "04-18", "05-01", "05-25", "06-16", "06-20", "07-09", "08-17", "10-10", "11-24", "12-08", "12-25"]),
    );
    expect(optionalDates("ar", 2025)).toEqual(on(2025, ["04-17", "05-02", "08-15", "11-21"]));
  });

  it("matches the official 2026 list, with the national holiday for the Pope's visit", () => {
    expect(dates("ar", 2026)).toEqual(
      on(2026, ["01-01", "02-16", "02-17", "03-24", "04-02", "04-03", "05-01", "05-25", "06-15", "06-20", "07-09", "08-17", "10-12", "11-09", "11-23", "12-08", "12-25"]),
    );
    expect(optionalDates("ar", 2026)).toEqual(on(2026, ["03-23", "07-10", "12-07"]));
  });

  it("moves holidays by the rules of Ley 27.399 for 2027", () => {
    expect(dates("ar", 2027)).toEqual(
      on(2027, ["01-01", "02-08", "02-09", "03-24", "03-26", "04-02", "05-01", "05-25", "06-20", "06-21", "07-09", "08-16", "10-11", "11-20", "12-08", "12-25"]),
    );
  });

  it("keeps 17 June on a Friday instead of moving it onto 20 June", () => {
    expect(dates("ar", 2033)).toContain("2033-06-17");
  });
});

describe("Chile", () => {
  it("matches the feriados of 2025, 2026 and 2027", () => {
    expect(dates("cl", 2025)).toEqual(
      on(2025, ["01-01", "04-18", "04-19", "05-01", "05-21", "06-20", "06-29", "07-16", "08-15", "09-18", "09-19", "10-12", "10-31", "11-01", "11-16", "12-08", "12-14", "12-25"]),
    );
    expect(dates("cl", 2026)).toEqual(
      on(2026, ["01-01", "04-03", "04-04", "05-01", "05-21", "06-21", "06-29", "07-16", "08-15", "09-18", "09-19", "10-12", "10-31", "11-01", "12-08", "12-25"]),
    );
    expect(dates("cl", 2027)).toEqual(
      on(2027, ["01-01", "03-26", "03-27", "05-01", "05-21", "06-21", "06-28", "07-16", "08-15", "09-17", "09-18", "09-19", "10-11", "10-31", "11-01", "12-08", "12-25"]),
    );
  });

  it("uses the date fixed by law for the first Día de los Pueblos Indígenas", () => {
    expect(dates("cl", 2021)).toContain("2021-06-21");
  });

  it("adds the conditional days of Ley 20.983 and article 35 ter", () => {
    expect(dates("cl", 2023)).toContain("2023-01-02");
    expect(dates("cl", 2034)).toContain("2034-01-02");
    expect(dates("cl", 2024)).toContain("2024-09-20");
    expect(dates("cl", 2029)).toContain("2029-09-17");
  });

  it("moves the Día de las Iglesias Evangélicas on Tuesdays and Wednesdays", () => {
    expect(dates("cl", 2023)).toContain("2023-10-27");
    expect(dates("cl", 2029)).toContain("2029-11-02");
  });
});

describe("Ecuador", () => {
  it("matches the official 2025 calendar and the decreed days off", () => {
    expect(dates("ec", 2025)).toEqual(
      on(2025, ["01-01", "01-02", "01-03", "03-03", "03-04", "04-17", "04-18", "05-02", "05-23", "08-11", "10-09", "10-10", "11-03", "11-04", "12-25"]),
    );
  });

  it("matches the official 2026 calendar and the decreed days off", () => {
    expect(dates("ec", 2026)).toEqual(
      on(2026, ["01-01", "01-02", "02-16", "02-17", "04-03", "04-30", "05-01", "05-25", "06-26", "08-10", "10-09", "11-02", "11-03", "11-20", "12-25"]),
    );
  });

  it("matches the official calendar for 2027, 2028 and 2029", () => {
    expect(dates("ec", 2027)).toEqual(
      on(2027, ["01-01", "02-08", "02-09", "03-26", "04-30", "05-24", "08-09", "10-08", "11-01", "11-02", "12-25"]),
    );
    expect(dates("ec", 2028)).toEqual(
      on(2028, ["01-01", "02-28", "02-29", "04-14", "05-01", "05-26", "08-11", "10-09", "11-02", "11-03", "12-25"]),
    );
    expect(dates("ec", 2029)).toEqual(
      on(2029, ["01-01", "02-12", "02-13", "03-30", "04-30", "05-25", "08-10", "10-08", "11-01", "11-02", "12-25"]),
    );
  });

  it("moves 2 and 3 November together", () => {
    expect(nameOn("ec", "2025-11-04")).toEqual(["Día de los Difuntos"]);
    expect(nameOn("ec", "2027-11-01")).toEqual(["Independencia de Cuenca"]);
    expect(dates("ec", 2022).filter((date) => date.startsWith("2022-11"))).toEqual(["2022-11-03", "2022-11-04"]);
    expect(dates("ec", 2030).filter((date) => date.startsWith("2030-11"))).toEqual(["2030-11-01", "2030-11-04"]);
  });
});

describe("Brasil", () => {
  it("matches the feriados nacionais of the federal calendar for 2025 and 2026", () => {
    expect(dates("br", 2025)).toEqual(
      on(2025, ["01-01", "04-18", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"]),
    );
    expect(dates("br", 2026)).toEqual(
      on(2026, ["01-01", "04-03", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"]),
    );
  });

  it("follows the federal laws for 2027", () => {
    expect(dates("br", 2027)).toEqual(
      on(2027, ["01-01", "03-26", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"]),
    );
  });

  it("counts 20 November only from 2024", () => {
    expect(dates("br", 2023)).not.toContain("2023-11-20");
  });

  it("keeps Carnaval and Corpus Christi apart as pontos facultativos", () => {
    expect(optionalDates("br", 2025)).toEqual(on(2025, ["03-03", "03-04", "06-19"]));
    expect(optionalDates("br", 2026)).toEqual(on(2026, ["02-16", "02-17", "06-04"]));
    expect(optionalDates("br", 2027)).toEqual(on(2027, ["02-08", "02-09", "05-27"]));
  });
});

describe("Uruguay", () => {
  it("counts only the paid holidays of Ley 12.590 for 2025, 2026 and 2027", () => {
    expect(dates("uy", 2025)).toEqual(on(2025, ["01-01", "03-01", "05-01", "07-18", "08-25", "12-25"]));
    expect(dates("uy", 2026)).toEqual(on(2026, ["01-01", "05-01", "07-18", "08-25", "12-25"]));
    expect(dates("uy", 2027)).toEqual(on(2027, ["01-01", "05-01", "07-18", "08-25", "12-25"]));
  });

  it("adds 1 March only in the years of the presidential handover", () => {
    expect(dates("uy", 2020)).toContain("2020-03-01");
    expect(dates("uy", 2030)).toContain("2030-03-01");
    expect(dates("uy", 2028)).not.toContain("2028-03-01");
    expect(dates("uy", 1980)).not.toContain("1980-03-01");
  });

  it("keeps Carnaval, the Semana de Turismo and the feriados laborables apart", () => {
    expect(optionalDates("uy", 2025)).toEqual(
      on(2025, ["01-06", "03-03", "03-04", "04-14", "04-15", "04-16", "04-17", "04-18", "04-19", "05-18", "06-19", "10-12", "11-02"]),
    );
    expect(optionalDates("uy", 2026)).toEqual(
      on(2026, ["01-06", "02-16", "02-17", "03-30", "03-31", "04-01", "04-02", "04-03", "04-19", "05-18", "06-19", "10-12", "11-02"]),
    );
    expect(optionalDates("uy", 2027)).toEqual(
      on(2027, ["01-06", "02-08", "02-09", "03-22", "03-23", "03-24", "03-25", "03-26", "04-19", "05-17", "06-19", "10-11", "11-02"]),
    );
  });

  it("moves only 19 April, 18 May and 12 October to Monday, as Ley 16.805 says", () => {
    const moved = optionalDaysOf("uy", 2027).flatMap((holiday) =>
      holiday.movedFrom === undefined ? [] : [[isoDate(holiday.movedFrom), isoDate(holiday.day)]],
    );
    expect(moved).toEqual([
      ["2027-05-18", "2027-05-17"],
      ["2027-10-12", "2027-10-11"],
    ]);
    expect(optionalDates("uy", 2019)).toContain("2019-04-22");
    expect(optionalDates("uy", 2023)).toContain("2023-10-16");
    expect(optionalDates("uy", 2024)).toContain("2024-04-22");
  });

  it("puts 19 April on the Monday of the Semana de Turismo when it moves there", () => {
    expect(optionalNamesOn("uy", "2011-04-18")).toEqual(["Semana de Turismo", "Desembarco de los Treinta y Tres Orientales"]);
  });
});
