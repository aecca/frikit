import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-to-text",
  category: "text",
  icon: "text-t",
  slug: { es: "imagen-a-texto", pt: "imagem-para-texto", en: "image-to-text" },
  layout: "workspace",
  input: "image",
  internet: "first-use",
  sample: ["recibo.jpg"],
} satisfies ToolInfo;
