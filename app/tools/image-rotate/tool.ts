import { RotateCwSquare } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-rotate",
  category: "images",
  icon: RotateCwSquare,
  slug: { es: "rotar-imagen", pt: "girar-imagem", en: "rotate-image" },
  name: { es: "Rotar imagen", pt: "Girar imagem", en: "Rotate image" },
  description: {
    es: "Gira tus fotos 90° o voltéalas en espejo, una por una o todas a la vez.",
    pt: "Gire suas fotos em 90° ou espelhe, uma por uma ou todas de uma vez.",
    en: "Rotate photos 90° or flip them, one by one or all at once.",
  },
  keywords: {
    es: ["girar foto", "voltear imagen", "efecto espejo", "rotar foto 90 grados", "girar imagen", "invertir imagen"],
    pt: ["girar foto", "espelhar imagem", "inverter imagem", "rodar imagem", "girar foto 90 graus"],
    en: ["rotate photo", "flip image", "mirror image", "rotate picture 90 degrees", "flip photo horizontally"],
  },
  input: "image",
  output: "image",
} satisfies ToolInfo;
