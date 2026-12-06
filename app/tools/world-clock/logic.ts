export type CityZone = {
  id: string;
  city: string;
  country: string;
  flag: string;
  tz: string;
};

export const worldCities: CityZone[] = [
  { id: "lima", city: "Lima", country: "PE", flag: "🇵🇪", tz: "America/Lima" },
  { id: "cdmx", city: "Ciudad de México", country: "MX", flag: "🇲🇽", tz: "America/Mexico_City" },
  { id: "bogota", city: "Bogotá", country: "CO", flag: "🇨🇴", tz: "America/Bogota" },
  { id: "santiago", city: "Santiago", country: "CL", flag: "🇨🇱", tz: "America/Santiago" },
  { id: "buenosaires", city: "Buenos Aires", country: "AR", flag: "🇦🇷", tz: "America/Argentina/Buenos_Aires" },
  { id: "saopaulo", city: "São Paulo", country: "BR", flag: "🇧🇷", tz: "America/Sao_Paulo" },
  { id: "newyork", city: "Nueva York / Miami", country: "US", flag: "🇺🇸", tz: "America/New_York" },
  { id: "losangeles", city: "Los Ángeles / SF", country: "US", flag: "🇺🇸", tz: "America/Los_Angeles" },
  { id: "madrid", city: "Madrid", country: "ES", flag: "🇪🇸", tz: "Europe/Madrid" },
  { id: "london", city: "Londres", country: "GB", flag: "🇬🇧", tz: "Europe/London" },
  { id: "lisbon", city: "Lisboa", country: "PT", flag: "🇵🇹", tz: "Europe/Lisbon" },
  { id: "tokyo", city: "Tokio", country: "JP", flag: "🇯🇵", tz: "Asia/Tokyo" },
];

export type ZoneSlot = {
  hour: number; // 0..23 in that zone
  minute: number;
  dayDelta: number; // -1, 0, +1 vs UTC date
  time24: string;
  time12: string;
  offsetLabel: string;
  isWorkHour: boolean; // 9..18
  isEvening: boolean; // 18..22 or 7..9
};

export function inspectZoneAt(instant: Date, tz: string, refDateIso: string): ZoneSlot {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZoneName: "shortOffset",
  }).formatToParts(instant);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const rawHour = Number(get("hour"));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(get("minute"));
  const localIso = `${get("year")}-${get("month")}-${get("day")}`;
  const dayDelta = localIso === refDateIso ? 0 : localIso > refDateIso ? 1 : -1;

  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const ampm = hour < 12 ? "AM" : "PM";

  return {
    hour,
    minute,
    dayDelta,
    time24: `${hh}:${mm}`,
    time12: `${h12}:${mm} ${ampm}`,
    offsetLabel: get("timeZoneName") || "UTC",
    isWorkHour: hour >= 9 && hour < 18,
    isEvening: (hour >= 7 && hour < 9) || (hour >= 18 && hour < 22),
  };
}

export function buildMeetingSummary(cities: CityZone[], dateIso: string, utcHour: number, utcMinute: number): string {
  const instant = new Date(`${dateIso}T${String(utcHour).padStart(2, "0")}:${String(utcMinute).padStart(2, "0")}:00Z`);
  return cities
    .map((c) => {
      const slot = inspectZoneAt(instant, c.tz, dateIso);
      const dayTag = slot.dayDelta > 0 ? " (+1d)" : slot.dayDelta < 0 ? " (-1d)" : "";
      return `${c.flag} ${c.city}: ${slot.time24} (${slot.time12})${dayTag} [${slot.offsetLabel}]`;
    })
    .join("\n");
}
