import { Link } from "react-router";
import { useLang } from "~/i18n/context";
import { settingsPath } from "~/lib/paths";
import { useRemembering } from "~/lib/stored";

export function SavedNote({ saved, unsaved, manage }: { saved: string; unsaved: string; manage: string }) {
  const lang = useLang();
  const remember = useRemembering();
  return (
    <p className="text-xs text-pretty text-muted-foreground">
      {remember ? saved : unsaved}{" "}
      <Link
        viewTransition
        to={`${settingsPath(lang)}#saved`}
        className="text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
      >
        {manage}
      </Link>
    </p>
  );
}
