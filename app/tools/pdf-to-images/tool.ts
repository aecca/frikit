import { Images } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-to-images",
  category: "pdf",
  icon: Images,
  slug: { es: "pdf-a-jpg", pt: "pdf-para-jpg", en: "pdf-to-jpg" },
  name: { es: "PDF a JPG", pt: "PDF para JPG", en: "PDF to JPG" },
  description: {
    es: "Convierte cada página de tu PDF en una imagen JPG o PNG.",
    pt: "Converta cada página do seu PDF em uma imagem JPG ou PNG.",
    en: "Turn each page of your PDF into a JPG or PNG image.",
  },
  keywords: {
    es: ["pdf a imagen", "convertir pdf a png", "pdf a foto", "convertir pdf a jpg", "pdf a png"],
    pt: ["pdf para imagem", "converter pdf em png", "pdf para foto", "converter pdf em jpg", "pdf para png"],
    en: ["pdf to image", "convert pdf to png", "pdf to picture", "pdf to png", "save pdf as jpg"],
  },
  input: "pdf",
  output: "image",
} satisfies ToolInfo;
