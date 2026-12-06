import { Stamp } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "image-watermark",
  category: "images",
  icon: Stamp,
  slug: { es: "marca-de-agua", pt: "marca-dagua", en: "watermark-image" },
  name: { es: "Agregar marca de agua", pt: "Adicionar marca d'água", en: "Add watermark" },
  description: {
    es: "Pon un texto o tu logo sobre muchas fotos a la vez.",
    pt: "Coloque um texto ou seu logo em várias fotos de uma vez.",
    en: "Put text or your logo on many photos at once.",
  },
  keywords: {
    es: ["marca de agua", "poner logo en fotos", "proteger fotos", "marca de agua en lote", "texto sobre imagen", "firma en fotos"],
    pt: ["marca d'água", "colocar logo na foto", "proteger fotos", "marca d'água em lote", "texto na imagem", "assinatura na foto"],
    en: ["watermark photos", "add logo to photos", "batch watermark", "text on image", "protect photos", "copyright photo"],
  },
  input: "image",
  output: "image",
} satisfies ToolInfo;
