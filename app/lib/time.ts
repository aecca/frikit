function decimalSeparator(locale: string) {
  return new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === "decimal")?.value ?? ".";
}

export function formatTime(seconds: number, locale: string, decimals = 0) {
  const factor = 10 ** decimals;
  const total = Math.round(Math.max(0, seconds) * factor) / factor;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total - hours * 3600 - minutes * 60;
  const whole = Math.floor(rest + 1e-9);
  const fraction = Math.round((rest - whole) * factor);
  const secondsText = String(whole).padStart(2, "0") + (decimals > 0 ? decimalSeparator(locale) + String(fraction).padStart(decimals, "0") : "");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${secondsText}` : `${minutes}:${secondsText}`;
}

export function parseTime(text: string): number | null {
  const parts = text.trim().replace(/\s/g, "").split(":");
  if (parts.length > 3 || parts.some((part) => part === "")) return null;
  const last = parts.at(-1) ?? "";
  if (!/^\d+([.,]\d+)?$/.test(last) || parts.slice(0, -1).some((part) => !/^\d+$/.test(part))) return null;
  const seconds = Number(last.replace(",", "."));
  const [hours, minutes] = parts.length === 3 ? [Number(parts[0]), Number(parts[1])] : [0, parts.length === 2 ? Number(parts[0]) : 0];
  if (parts.length > 1 && seconds >= 60) return null;
  if (parts.length === 3 && minutes >= 60) return null;
  return hours * 3600 + minutes * 60 + seconds;
}
