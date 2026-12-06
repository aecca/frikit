import { allMessages } from "~/i18n/all.server";
import { categoryPath } from "~/lib/paths";
import { groups, toolHref } from "~/lib/registry";
import { siteUrl } from "~/lib/seo.server";

export function loader() {
  const messages = allMessages.es;
  const t = messages.app;
  const lines = [
    "# frikit",
    "",
    `> ${t.homeDescription}`,
    "",
    "Cada herramienta está en español (/slug), portugués (/pt/slug) e inglés (/en/slug). Todo corre en el navegador: los archivos no se suben a ningún servidor.",
    "",
    `La lista completa, con el tipo de archivo que abre y entrega cada herramienta, está en ${siteUrl}/tools.json.`,
    "",
    "En navegadores con WebMCP, cada página registra find_tools, plan_task y open_tool, y cada herramienta agrega las suyas. plan_task convierte un pedido en palabras, como «junta estos PDF y que pese menos de 2 MB», en las herramientas que lo hacen, en orden.",
    ...groups.flatMap((group) => [
      "",
      `## [${t.categories[group.category]}](${siteUrl}${categoryPath("es", group.category)})`,
      "",
      ...group.tools.map((tool) => {
        const texts = messages.tools[tool.id];
        return `- [${texts.name}](${siteUrl}${toolHref(tool, "es")}): ${texts.description}`;
      }),
    ]),
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
