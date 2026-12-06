import { SquareBottomDashedScissors } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "remove-background",
  category: "images",
  icon: SquareBottomDashedScissors,
  slug: { es: "quitar-fondo", pt: "remover-fundo", en: "remove-background" },
  name: { es: "Quitar fondo de imagen", pt: "Remover fundo de imagem", en: "Remove image background" },
  description: {
    es: "Borra el fondo de fotos de personas y productos, y descarga un PNG sin fondo.",
    pt: "Apague o fundo de fotos de pessoas e produtos e baixe um PNG sem fundo.",
    en: "Remove the background from people and product photos, as a transparent PNG.",
  },
  keywords: {
    es: ["eliminar fondo", "fondo transparente", "quitar fondo a foto de producto", "png sin fondo", "borrar fondo"],
    pt: ["tirar fundo", "fundo transparente", "remover fundo de foto", "png sem fundo", "apagar fundo"],
    en: ["background remover", "transparent background", "remove bg", "cut out image", "transparent png"],
  },
  input: "image",
  output: "image",
} satisfies ToolInfo;
