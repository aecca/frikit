import { CalendarClock } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "timestamp-converter",
  category: "dev",
  icon: CalendarClock,
  slug: { es: "convertir-timestamp", pt: "converter-timestamp", en: "timestamp-converter" },
  name: { es: "Conversor de timestamp", pt: "Conversor de timestamp", en: "Timestamp converter" },
  description: {
    es: "Pasa un timestamp Unix a fecha y hora, o una fecha a timestamp.",
    pt: "Converta timestamp Unix em data e hora, ou uma data em timestamp.",
    en: "Turn a Unix timestamp into a date and time, or a date into one.",
  },
  keywords: {
    es: ["unix timestamp", "tiempo unix", "epoch", "timestamp a fecha", "fecha a timestamp", "milisegundos a fecha", "iso 8601"],
    pt: ["unix timestamp", "tempo unix", "epoch", "timestamp para data", "data para timestamp", "milissegundos para data", "iso 8601"],
    en: ["unix timestamp", "epoch converter", "timestamp to date", "date to timestamp", "milliseconds to date", "iso 8601"],
  },
} satisfies ToolInfo;
