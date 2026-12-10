import { useId, type ReactNode } from "react";
import { Link } from "react-router";
import { CoffeeIcon, DownloadIcon } from "~/components/icons";
import { LocaleMenu } from "~/components/locale-menu";
import { EraseCard } from "~/components/erase-card";
import { ProfileCard } from "~/components/profile-card";
import { SavedCard } from "~/components/saved-card";
import { StorageCard } from "~/components/storage-card";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { allMessages } from "~/i18n/all.server";
import { useLang, useMessages } from "~/i18n/context";
import { install, useInstall } from "~/lib/install";
import { byLang, langFromRequest, privacyPath, settingsPath } from "~/lib/paths";
import { coffeeUrl } from "~/lib/project";
import { pageMeta } from "~/lib/seo.server";
import { chooseColorScheme, useSchemeChoice, type SchemeChoice } from "~/lib/theme";
import type { Route } from "./+types/settings";

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const messages = allMessages[lang];
  return {
    meta: pageMeta({
      lang,
      title: `${messages.app.settings} · frikit`,
      description: messages.settings.description,
      alternates: byLang(settingsPath),
      robots: "noindex, follow",
    }),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return loaderData.meta;
}

export default function Settings() {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.settings;
  return (
    <div className="mx-auto w-full max-w-3xl px-5 pt-10 pb-16 sm:px-8 sm:pt-14">
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] text-balance sm:text-[2rem]">{messages.app.settings}</h1>
      <p className="mt-3 text-pretty text-muted-foreground sm:text-lg">
        {t.intro}{" "}
        <Link
          viewTransition
          to={privacyPath(lang)}
          className="text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
        >
          {t.privacy}
        </Link>
      </p>

      <section className="mt-8 grid divide-y rounded-2xl border bg-card">
        <ThemeRow />
        <Row title={t.place.title} hint={t.place.hint}>
          {() => <LocaleMenu alternates={byLang(settingsPath)} className="border bg-background" />}
        </Row>
        <InstallRow />
      </section>

      <ProfileCard />

      <SavedCard />

      <StorageCard />

      <EraseCard />

      {coffeeUrl && (
        <section className="mt-8 flex flex-wrap items-center gap-4 rounded-2xl border bg-card p-5 sm:p-6">
          <div className="grid min-w-0 flex-1 basis-64 gap-1">
            <h2 className="text-[15px] font-semibold">{t.support.title}</h2>
            <p className="text-sm text-pretty text-muted-foreground">{t.support.body}</p>
          </div>
          <a href={coffeeUrl} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "secondary" })}>
            <CoffeeIcon aria-hidden />
            {messages.app.coffee}
            <span className="sr-only"> {messages.app.newTab}</span>
          </a>
        </section>
      )}
    </div>
  );
}

function Row({ title, hint, children }: { title: string; hint: string; children?: (labelledBy: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 p-5 sm:px-6">
      <div className="grid min-w-0 flex-1 basis-64 gap-1">
        <h2 id={id} className="text-[15px] font-semibold">
          {title}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">{hint}</p>
      </div>
      {children?.(id)}
    </div>
  );
}

function ThemeRow() {
  const t = useMessages().settings.theme;
  const choice = useSchemeChoice();
  const options = [
    { value: "light", label: t.light },
    { value: "dark", label: t.dark },
    { value: "auto", label: t.auto },
  ] as const satisfies readonly { value: SchemeChoice; label: string }[];
  return (
    <Row title={t.title} hint={t.hint}>
      {(labelledBy) => <SegmentedControl aria-labelledby={labelledBy} value={choice} onValueChange={chooseColorScheme} options={options} />}
    </Row>
  );
}

function InstallRow() {
  const messages = useMessages();
  const t = messages.settings.install;
  const state = useInstall();
  if (state === "unavailable") return null;
  return (
    <Row title={t.title} hint={state === "installed" ? t.installed : t.available}>
      {() =>
        state === "available" && (
          <Button variant="outline" onClick={() => void install()}>
            <DownloadIcon aria-hidden />
            {messages.app.install}
          </Button>
        )
      }
    </Row>
  );
}
