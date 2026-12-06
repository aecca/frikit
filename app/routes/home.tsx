import { FileInput, FileInputDropzone } from "@ui-sdk/react/file-input";
import { useOpenFiles } from "~/components/app-frame";
import { CategoryTiles } from "~/components/category-tiles";
import { FileView } from "~/components/file-view";
import { Hero } from "~/components/hero";
import { RecentTools } from "~/components/recent-tools";
import { useMessages } from "~/i18n/context";
import { allMessages } from "~/i18n/all.server";
import { byLang, categoryPath, homePath, langFromRequest } from "~/lib/paths";
import { groups, tools } from "~/lib/registry";
import { cheer } from "~/lib/pet";
import { pageMeta, websiteJsonLd } from "~/lib/seo.server";
import type { Route } from "./+types/home";

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const t = allMessages[lang].app;
  return {
    meta: pageMeta({
      lang,
      title: `frikit: ${t.homeTitle.toLowerCase()}`,
      description: t.homeDescription,
      alternates: byLang(homePath),
      jsonLd: websiteJsonLd({
        lang,
        path: homePath(lang),
        description: t.homeDescription,
        categories: groups.map((group) => ({
          name: t.categories[group.category],
          path: categoryPath(lang, group.category),
        })),
      }),
    }),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return loaderData.meta;
}

export default function Home() {
  const t = useMessages().home;
  const { files, setFiles } = useOpenFiles();
  return (
    <FileInput
      multiple
      value={[]}
      onValueChange={(added) => {
        if (added.length === 0) return;
        cheer();
        setFiles([...added]);
      }}
      announcement={(change) => (change.added.length > 0 ? t.added(change.added.length) : null)}
    >
      <FileInputDropzone target="document" pasteTarget="document" className="group/drop p-2 sm:p-2.5">
        {files.length > 0 ? (
          <FileView files={files} onClear={() => setFiles([])} />
        ) : (
          <>
            <Hero />
            <RecentTools />
            <section className="px-2 pt-8 sm:px-4">
              <h2 className="mb-3.5 flex items-baseline gap-2.5 text-[17px] font-semibold tracking-[-0.01em]">
                {t.allTools}
                <span className="text-sm font-normal text-muted-foreground tabular-nums">{tools.length}</span>
              </h2>
              <CategoryTiles />
            </section>
          </>
        )}
      </FileInputDropzone>
    </FileInput>
  );
}
