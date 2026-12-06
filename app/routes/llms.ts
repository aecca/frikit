import { catalog } from "~/lib/catalog.server";
import { ui } from "~/lib/i18n";
import { siteUrl } from "~/lib/seo";

export function loader() {
  const t = ui.es;
  const lines = [
    "# frikit",
    "",
    `> ${t.homeDescription}`,
    "",
    "Cada herramienta está en español (/slug), portugués (/pt/slug) e inglés (/en/slug). Todo corre en el navegador: los archivos no se suben a ningún servidor.",
    "",
    `La lista completa, con el tipo de archivo que abre y entrega cada herramienta, está en ${siteUrl}/tools.json.`,
    "",
    "En navegadores con WebMCP, cada página registra find_tools y open_tool, y cada herramienta agrega las suyas.",
    ...catalog("es").flatMap((group) => [
      "",
      `## ${t.categories[group.category]}`,
      "",
      ...group.tools.map((tool) => `- [${tool.name}](${siteUrl}${tool.href}): ${tool.description}`),
    ]),
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
