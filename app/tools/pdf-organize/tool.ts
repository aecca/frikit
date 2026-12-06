import { LayoutGrid } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pdf-organize",
  category: "pdf",
  icon: LayoutGrid,
  slug: { es: "organizar-pdf", pt: "organizar-pdf", en: "organize-pdf" },
  name: { es: "Organizar PDF", pt: "Organizar PDF", en: "Organize PDF" },
  description: {
    es: "Cambia el orden de las páginas, borra las que sobran o gíralas.",
    pt: "Mude a ordem das páginas, exclua as que sobram ou gire-as.",
    en: "Change the page order, delete the pages you don't need or rotate them.",
  },
  keywords: {
    es: ["eliminar páginas de un pdf", "quitar páginas de un pdf", "ordenar páginas pdf", "mover páginas pdf", "reordenar pdf"],
    pt: ["excluir páginas de pdf", "remover páginas de pdf", "reorganizar páginas pdf", "mudar ordem das páginas pdf", "mover páginas pdf"],
    en: ["delete pages from pdf", "remove pdf pages", "reorder pdf pages", "rearrange pdf pages", "move pdf pages"],
  },
  input: "pdf",
  output: "pdf",
} satisfies ToolInfo;
