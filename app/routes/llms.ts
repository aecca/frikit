import { allMessages } from "~/i18n/all.server";
import { isFormat } from "~/lib/formats";
import { keywordCopy } from "~/lib/hub-copy/index.server";
import { keywordPages, type KeywordPage } from "~/lib/keywords";
import { categoryPath } from "~/lib/paths";
import { groups, toolHref } from "~/lib/registry";
import { author, repoUrl } from "~/lib/project";
import { siteUrl } from "~/lib/seo.server";
import { skill } from "~/lib/skill.server";

function keywordLine({ keyword, path }: KeywordPage) {
  const copy = keywordCopy("es", keyword);
  return copy ? [`- [${copy.h1}](${siteUrl}${path}): ${copy.description}`] : [];
}

export function loader() {
  const messages = allMessages.es;
  const pages = keywordPages("es");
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
    "",
    `Skill para agentes: ${siteUrl}${skill.path}. También se instala con \`npx skills add aecca/frikit\`.`,
    "",
    `Los feriados, tasas de IVA, tablas de impuestos, reglas laborales y límites de archivos que usan las herramientas por país están en ${siteUrl}/data/index.json, en JSON abierto a cualquier sitio, cada valor con su fuente oficial.`,
    "",
    `Código abierto bajo AGPL-3.0 en ${repoUrl}. Hecho por ${author.name}.`,
    "",
    "## Por formato",
    "",
    ...pages.filter((page) => isFormat(page.keyword)).flatMap(keywordLine),
    "",
    "## Por tema",
    "",
    ...pages.filter((page) => !isFormat(page.keyword)).flatMap(keywordLine),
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
