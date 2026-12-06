import { Sigma } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "equation-solver",
  category: "calculators",
  icon: Sigma,
  layout: "workspace",
  slug: {
    es: "ecuaciones-y-matrices",
    pt: "equacoes-e-matrizes",
    en: "equations-matrix-solver",
  },
};
