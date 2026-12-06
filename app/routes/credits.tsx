import { ExternalLink } from "~/components/external-link";
import { Shell } from "~/components/shell";
import { type CreditGroup, creditGroups } from "~/lib/credits";
import { ui } from "~/lib/i18n";
import { byLang, creditsPath, langFromRequest, type Lang } from "~/lib/paths";
import { pageMeta } from "~/lib/seo";
import type { Route } from "./+types/credits";

const texts = {
  es: {
    intro: ["frikit es código abierto bajo la licencia ", " y funciona gracias a estos proyectos, también abiertos."],
    description: "Los proyectos de código abierto que usa frikit y sus licencias.",
    groups: {
      pdf: "PDF",
      images: "Imágenes",
      media: "Video y audio",
      models: "Inteligencia artificial",
      codes: "Códigos y archivos",
      interface: "Interfaz",
    },
  },
  pt: {
    intro: ["O frikit é código aberto sob a licença ", " e funciona graças a estes projetos, também abertos."],
    description: "Os projetos de código aberto que o frikit usa e suas licenças.",
    groups: {
      pdf: "PDF",
      images: "Imagens",
      media: "Vídeo e áudio",
      models: "Inteligência artificial",
      codes: "Códigos e arquivos",
      interface: "Interface",
    },
  },
  en: {
    intro: ["frikit is open source under the ", " license and runs on these open source projects."],
    description: "The open source projects frikit uses and their licenses.",
    groups: {
      pdf: "PDF",
      images: "Images",
      media: "Video and audio",
      models: "Artificial intelligence",
      codes: "Codes and files",
      interface: "Interface",
    },
  },
} satisfies Record<Lang, { intro: [string, string]; description: string; groups: Record<CreditGroup, string> }>;

export function loader({ request }: Route.LoaderArgs) {
  return { lang: langFromRequest(request) };
}

export function meta({ loaderData }: Route.MetaArgs) {
  const { lang } = loaderData;
  return pageMeta({
    lang,
    title: `${ui[lang].credits} · frikit`,
    description: texts[lang].description,
    alternates: byLang(creditsPath),
  });
}

export default function Credits({ loaderData }: Route.ComponentProps) {
  const { lang } = loaderData;
  const own = texts[lang];
  return (
    <Shell lang={lang} alternates={byLang(creditsPath)}>
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-[2rem]">
        {ui[lang].credits}
      </h1>
      <p className="mt-3 max-w-2xl text-pretty text-muted-foreground sm:text-lg">
        {own.intro[0]}
        <ExternalLink lang={lang} href="https://www.gnu.org/licenses/agpl-3.0.html">
          AGPL-3.0
        </ExternalLink>
        {own.intro[1]}
      </p>
      {creditGroups.map((group) => (
        <section key={group.id} className="mt-12">
          <h2 className="mb-1 text-lg font-semibold tracking-tight">{own.groups[group.id]}</h2>
          <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
            {group.credits.map((credit) => (
              <li key={credit.name} className="flex items-baseline justify-between gap-4 border-b py-3 text-[15px]">
                <ExternalLink lang={lang} href={credit.url}>
                  {credit.name}
                </ExternalLink>
                <span className="shrink-0 text-sm text-muted-foreground">{credit.license}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Shell>
  );
}
