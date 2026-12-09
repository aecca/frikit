import { FileInput, FileInputDropzone } from "@ui-sdk/react/file-input";
import { useLocation } from "react-router";
import { useOpenFiles } from "~/components/app-frame";
import { FileView } from "~/components/file-view";
import { Hero } from "~/components/hero";
import { TopTools } from "~/components/top-tools";
import { useLang, useMessages } from "~/i18n/context";
import { allMessages } from "~/i18n/all.server";
import { problemFrom } from "~/lib/extension";
import { deliveryLimit } from "~/lib/extension-channel";
import { formatBytes } from "~/lib/files";
import { hubCopy } from "~/lib/hub-copy/index.server";
import { useNumberLocale } from "~/lib/numbers";
import { byLang, categoryPath, homePath, langFromRequest } from "~/lib/paths";
import { groups } from "~/lib/registry";
import { cheer } from "~/lib/pet";
import { pageMeta, websiteJsonLd } from "~/lib/seo.server";
import type { Route } from "./+types/home";

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const t = allMessages[lang].app;
  const copy = hubCopy[lang].home;
  return {
    meta: pageMeta({
      lang,
      title: copy.title,
      description: copy.description,
      alternates: byLang(homePath),
      jsonLd: websiteJsonLd({
        lang,
        path: homePath(lang),
        description: copy.description,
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
  const lang = useLang();
  const locale = useNumberLocale(lang);
  const problem = problemFrom(useLocation().state);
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
      <FileInputDropzone target="document" pasteTarget="document" className="group/drop">
        {files.length > 0 ? (
          <FileView files={files} onClear={() => setFiles([])} />
        ) : (
          <>
            {problem && (
              <p role="alert" className="mx-5 mt-8 rounded-xl border bg-card px-4 py-2.5 text-center text-sm text-pretty sm:mx-auto sm:max-w-lg">
                {problem === "tooBig" ? t.extension.tooBig(formatBytes(deliveryLimit, locale)) : t.extension.download}
              </p>
            )}
            <Hero />
            <TopTools />
          </>
        )}
      </FileInputDropzone>
    </FileInput>
  );
}
