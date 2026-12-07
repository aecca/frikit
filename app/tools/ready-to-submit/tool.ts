import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "ready-to-submit",
  category: "documents",
  icon: "file-arrow-up",
  slug: { es: "listo-para-tramite", pt: "pronto-para-enviar", en: "ready-to-submit" },
  input: ["pdf", "image"],
  layout: "workspace",
  countries: ["PE", "MX", "CO", "BR", "AR", "CL"],
} satisfies ToolInfo;
