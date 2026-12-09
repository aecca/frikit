import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "ready-to-submit",
  category: "documents",
  icon: "file-arrow-up",
  slug: { es: "listo-para-tramite", pt: "pronto-para-enviar", en: "ready-to-submit" },
  input: ["pdf", "image"],
  layout: "workspace",
  internet: "first-use",
  sample: ["solicitud.pdf", "recibo.jpg"],
} satisfies ToolInfo;
