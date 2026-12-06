const dayMs = 86_400_000;

export const weekdays = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };

export function dayOf(year: number, month: number, day: number) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return Math.floor(date.getTime() / dayMs);
}

export function isoDate(day: number) {
  return new Date(day * dayMs).toISOString().slice(0, 10);
}

export function parseIsoDate(text: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const day = dayOf(Number(match[1]), Number(match[2]), Number(match[3]));
  return isoDate(day) === text ? day : null;
}

export function yearOf(day: number) {
  return new Date(day * dayMs).getUTCFullYear();
}

export function weekdayOf(day: number) {
  return (((day + 4) % 7) + 7) % 7;
}

export function utcDate(day: number) {
  return new Date(day * dayMs);
}

export function addMonths(day: number, months: number) {
  const date = new Date(day * dayMs);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return dayOf(year, month + 1, Math.min(date.getUTCDate(), last));
}

export function easterSunday(year: number) {
  const golden = year % 19;
  const century = Math.floor(year / 100);
  const yearInCentury = year % 100;
  const leapCenturies = Math.floor(century / 4);
  const centuryRest = century % 4;
  const correction = Math.floor((century + 8) / 25);
  const moonCorrection = Math.floor((century - correction + 1) / 3);
  const epact = (19 * golden + century - leapCenturies - moonCorrection + 15) % 30;
  const leapYears = Math.floor(yearInCentury / 4);
  const yearRest = yearInCentury % 4;
  const weekday = (32 + 2 * centuryRest + 2 * leapYears - epact - yearRest) % 7;
  const shift = Math.floor((golden + 11 * epact + 22 * weekday) / 451);
  const month = Math.floor((epact + weekday - 7 * shift + 114) / 31);
  const day = ((epact + weekday - 7 * shift + 114) % 31) + 1;
  return dayOf(year, month, day);
}

export function nthWeekday(year: number, month: number, weekday: number, n: number) {
  const first = dayOf(year, month, 1);
  return first + ((weekday - weekdayOf(first) + 7) % 7) + (n - 1) * 7;
}

export function nextMonday(day: number) {
  return day + ((8 - weekdayOf(day)) % 7);
}

const solsticeTerms = [
  [485, 324.96, 1934.136],
  [203, 337.23, 32964.467],
  [199, 342.08, 20.186],
  [182, 27.85, 445267.112],
  [156, 73.14, 45036.886],
  [136, 171.52, 22518.443],
  [77, 222.54, 65928.934],
  [74, 296.72, 3034.906],
  [70, 243.58, 9037.513],
  [58, 119.81, 33718.147],
  [52, 297.17, 150.678],
  [50, 21.02, 2281.226],
  [45, 247.54, 29929.562],
  [44, 325.15, 31555.956],
  [29, 60.93, 4443.417],
  [18, 155.12, 67555.328],
  [17, 288.79, 4562.452],
  [16, 198.04, 62894.029],
  [14, 199.76, 31436.921],
  [12, 95.39, 14577.848],
  [12, 287.11, 31931.756],
  [12, 320.81, 34777.259],
  [9, 227.73, 1222.114],
  [8, 15.45, 16859.074],
];

const terrestrialTimeLeadSeconds = 69;

function cosDegrees(degrees: number) {
  return Math.cos((degrees * Math.PI) / 180);
}

export function juneSolstice(year: number) {
  const millennia = (year - 2000) / 1000;
  const mean =
    2451716.56767 +
    365241.62603 * millennia +
    0.00325 * millennia ** 2 +
    0.00888 * millennia ** 3 -
    0.0003 * millennia ** 4;
  const centuries = (mean - 2451545) / 36525;
  const anomaly = 35999.373 * centuries - 2.47;
  const scale = 1 + 0.0334 * cosDegrees(anomaly) + 0.0007 * cosDegrees(2 * anomaly);
  const sum = solsticeTerms.reduce((total, [a, b, c]) => total + a * cosDegrees(b + c * centuries), 0);
  const julian = mean + (0.00001 * sum) / scale;
  return new Date((julian - 2440587.5) * dayMs - terrestrialTimeLeadSeconds * 1000);
}

export function localDay(instant: Date, utcOffsetHours: number) {
  return Math.floor((instant.getTime() + utcOffsetHours * 3_600_000) / dayMs);
}
