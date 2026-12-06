import { useLang } from "~/i18n/context";
import type { Localized } from "~/lib/paths";

type HubLabels = {
  popular: string;
  all: string;
  byFormat: string;
  formats: string;
  tools: (count: number) => string;
};

const labels: Localized<HubLabels> = {
  es: {
    popular: "Más usadas",
    all: "Todas",
    byFormat: "Por formato",
    formats: "Formatos",
    tools: (count) => (count === 1 ? "1 herramienta" : `${count} herramientas`),
  },
  pt: {
    popular: "Mais usadas",
    all: "Todas",
    byFormat: "Por formato",
    formats: "Formatos",
    tools: (count) => (count === 1 ? "1 ferramenta" : `${count} ferramentas`),
  },
  en: {
    popular: "Most used",
    all: "All",
    byFormat: "By format",
    formats: "Formats",
    tools: (count) => (count === 1 ? "1 tool" : `${count} tools`),
  },
};

export function useHubLabels() {
  return labels[useLang()];
}
