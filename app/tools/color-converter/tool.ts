import { Palette } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "color-converter",
  category: "dev",
  icon: Palette,
  slug: { es: "conversor-de-colores", pt: "conversor-de-cores", en: "color-converter" },
  name: { es: "Conversor de colores", pt: "Conversor de cores", en: "Color converter" },
  description: {
    es: "Pasa colores entre HEX, RGB, HSL y OKLCH, y revisa su contraste.",
    pt: "Converta cores entre HEX, RGB, HSL e OKLCH e confira o contraste.",
    en: "Convert colors between HEX, RGB, HSL and OKLCH and check contrast.",
  },
  keywords: {
    es: ["hex a rgb", "rgb a hex", "hsl", "oklch", "contraste wcag", "selector de color", "código de color"],
    pt: ["hex para rgb", "rgb para hex", "hsl", "oklch", "contraste wcag", "seletor de cores", "código de cor"],
    en: ["hex to rgb", "rgb to hex", "hsl", "oklch", "wcag contrast checker", "color picker", "color code"],
  },
} satisfies ToolInfo;
