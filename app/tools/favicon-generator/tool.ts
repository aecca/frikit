import { AppWindow } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "favicon-generator",
  category: "dev",
  icon: AppWindow,
  slug: { es: "generador-favicon", pt: "gerador-favicon", en: "favicon-generator" },
  name: { es: "Generador de favicon", pt: "Gerador de favicon", en: "Favicon generator" },
  description: {
    es: "Crea el favicon y los íconos de tu sitio a partir de una imagen.",
    pt: "Crie o favicon e os ícones do seu site a partir de uma imagem.",
    en: "Make your website's favicon and app icons from one image.",
  },
  keywords: {
    es: ["favicon", "favicon.ico", "convertir png a ico", "apple touch icon", "ícono de página web", "íconos para pwa"],
    pt: ["favicon", "favicon.ico", "converter png para ico", "apple touch icon", "ícone do site", "ícones para pwa"],
    en: ["favicon", "favicon.ico", "png to ico", "apple touch icon", "website icon", "pwa icons"],
  },
  input: "image",
} satisfies ToolInfo;
