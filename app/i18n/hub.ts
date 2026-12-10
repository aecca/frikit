import { useLang } from "~/i18n/context";
import type { Localized } from "~/lib/paths";

type HubLabels = {
  all: string;
  formats: string;
  topics: string;
  countries: string;
  tags: string;
  tools: (count: number) => string;
  sources: string;
  sourcesNote: (checked: string) => string;
  allData: string;
};

const labels: Localized<HubLabels> = {
  es: {
    all: "Todas",
    formats: "Formatos",
    topics: "Temas",
    countries: "Países",
    tags: "Etiquetas",
    tools: (count) => (count === 1 ? "1 herramienta" : `${count} herramientas`),
    sources: "Fuentes",
    sourcesNote: (checked) => `Cada dato sale de una norma o de un sitio oficial. Revisados: ${checked}.`,
    allData: "Ver todos los datos en GitHub",
  },
  pt: {
    all: "Todas",
    formats: "Formatos",
    topics: "Temas",
    countries: "Países",
    tags: "Tags",
    tools: (count) => (count === 1 ? "1 ferramenta" : `${count} ferramentas`),
    sources: "Fontes",
    sourcesNote: (checked) => `Cada dado vem de uma norma ou de um site oficial. Revisados: ${checked}.`,
    allData: "Ver todos os dados no GitHub",
  },
  en: {
    all: "All",
    formats: "Formats",
    topics: "Topics",
    countries: "Countries",
    tags: "Tags",
    tools: (count) => (count === 1 ? "1 tool" : `${count} tools`),
    sources: "Sources",
    sourcesNote: (checked) => `Every figure comes from a law or an official site. Checked: ${checked}.`,
    allData: "See all the data on GitHub",
  },
};

export function useHubLabels() {
  return labels[useLang()];
}
