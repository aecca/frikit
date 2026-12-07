export type Scale = { min: number; max: number; ticks: number[] };

function niceStep(raw: number) {
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power;
}

function clean(value: number) {
  return Number(value.toPrecision(12)) || 0;
}

export function niceScale(low: number, high: number, count = 5): Scale {
  let min = Math.min(low, high);
  let max = Math.max(low, high);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1, ticks: [0, 1] };
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }
  const step = niceStep((max - min) / Math.max(1, count));
  const start = Math.floor(min / step + 1e-9) * step;
  const end = Math.ceil(max / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let i = 0; start + i * step <= end + step * 1e-9; i += 1) ticks.push(clean(start + i * step));
  return { min: clean(start), max: clean(end), ticks };
}

export function tickFormat(ticks: number[], locale: string) {
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : 1;
  const largest = Math.max(0, ...ticks.map(Math.abs));
  const format =
    largest >= 1e5
      ? new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 })
      : new Intl.NumberFormat(locale, { maximumFractionDigits: Math.max(0, Math.ceil(-Math.log10(step) - 1e-9)) });
  return (value: number) => format.format(value);
}
