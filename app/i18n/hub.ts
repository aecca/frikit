import { useLang } from "~/i18n/context";
import type { Localized } from "~/lib/paths";

type HubLabels = {
  all: string;
  formats: string;
  topics: string;
  tools: (count: number) => string;
};

const labels: Localized<HubLabels> = {
  es: {
    all: "Todas",
    formats: "Formatos",
    topics: "Temas",
    tools: (count) => (count === 1 ? "1 herramienta" : `${count} herramientas`),
  },
  pt: {
    all: "Todas",
    formats: "Formatos",
    topics: "Temas",
    tools: (count) => (count === 1 ? "1 ferramenta" : `${count} ferramentas`),
  },
  en: {
    all: "All",
    formats: "Formats",
    topics: "Topics",
    tools: (count) => (count === 1 ? "1 tool" : `${count} tools`),
  },
};

export function useHubLabels() {
  return labels[useLang()];
}
