import { Globe } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "world-clock",
  category: "calculators",
  icon: Globe,
  layout: "workspace",
  slug: {
    es: "zonas-horarias-reuniones",
    pt: "fusos-horarios-reunioes",
    en: "world-timezone-planner",
  },
};
