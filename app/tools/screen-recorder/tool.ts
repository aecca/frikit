import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "screen-recorder",
  category: "media",
  icon: "record",
  slug: { es: "grabar-pantalla", pt: "gravar-tela", en: "screen-recorder" },
  output: "video",
  internet: "first-use",
} satisfies ToolInfo;
