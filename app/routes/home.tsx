import { FileInput, FileInputDropzone } from "@ui-sdk/react/file-input";
import { useOpenFiles } from "~/components/app-frame";
import { FileView } from "~/components/file-view";
import { Hero } from "~/components/hero";
import { HomeHubs } from "~/components/home-hubs";
import { RecentTools } from "~/components/recent-tools";
import { useMessages } from "~/i18n/context";
import { allMessages } from "~/i18n/all.server";
import { byLang, categoryPath, homePath, langFromRequest } from "~/lib/paths";
import { groups } from "~/lib/registry";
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
            <HomeHubs />
          </>
        )}
      </FileInputDropzone>
    </FileInput>
  );
}
