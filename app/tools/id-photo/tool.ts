import { SquareUser } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "id-photo",
  category: "images",
  icon: SquareUser,
  slug: { es: "foto-carnet", pt: "foto-3x4", en: "passport-photo" },
  name: { es: "Foto para carné y pasaporte", pt: "Foto 3x4 e de passaporte", en: "Passport and ID photo" },
  description: {
    es: "Recorta tu foto a la medida de carné, pasaporte o visa, lista para imprimir.",
    pt: "Recorte sua foto 3x4, de passaporte ou de visto, pronta para imprimir.",
    en: "Crop your photo to passport, visa or ID size, ready to print.",
  },
  keywords: {
    es: [
      "foto tamaño carnet",
      "foto tamaño pasaporte",
      "foto tamaño infantil",
      "foto para visa",
      "foto 3x4",
      "foto 4x4",
      "foto visa americana",
      "foto carné",
    ],
    pt: [
      "foto 3x4",
      "foto para documento",
      "foto de passaporte",
      "foto para visto",
      "foto 3x4 online",
      "imprimir foto 3x4",
    ],
    en: ["passport photo", "id photo", "visa photo", "2x2 photo", "passport photo maker", "passport photo print sheet"],
  },
  input: "image",
  output: "image",
} satisfies ToolInfo;
