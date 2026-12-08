import { choice, type Field, type Fields, isDay } from "~/lib/link-state";
import { canonicalZone, zoneKey } from "./logic";
import { cityAliases } from "./zones";

export type Pick = { zone: string; alias: string | null };

export const durations = ["15", "30", "45", "60", "90", "120"] as const;

export type Duration = (typeof durations)[number];

export type LinkValues = { zones: Pick[]; at: number; duration: Duration };

const mostZones = 24;

const zones: Field<Pick[]> = {
  write: (picks) => picks.map((pick) => (pick.alias ? `${pick.zone}~${pick.alias}` : pick.zone)).join(","),
  read: (text) => {
    const picks: Pick[] = [];
    for (const item of text.split(",")) {
      const [zone, alias, extra] = item.split("~");
      if (extra !== undefined || !zone || !canonicalZone(zone)) return undefined;
      if (alias !== undefined && !(cityAliases[zoneKey(zone)] ?? []).includes(alias)) return undefined;
      if (!picks.some((pick) => zoneKey(pick.zone) === zoneKey(zone))) picks.push({ zone, alias: alias ?? null });
    }
    return picks.length <= mostZones ? picks : undefined;
  },
};

const at: Field<number> = {
  write: (instant) => `${new Date(instant).toISOString().slice(0, 16)}Z`,
  read: (text) => {
    const match = /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):(00|15|30|45)Z$/.exec(text);
    return match && isDay(match[1]) ? Date.parse(`${match[1]}T${match[2]}:${match[3]}:00Z`) : undefined;
  },
};

export const linkFields: Fields<LinkValues> = { zones, at, duration: choice(durations) };
