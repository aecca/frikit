import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "world-clock",
  category: "calculators",
  icon: "globe-hemisphere-west",
  slug: {
    es: "zonas-horarias-reuniones",
    pt: "fusos-horarios-reunioes",
    en: "world-timezone-planner",
  },
} satisfies ToolInfo;
