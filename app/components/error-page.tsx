import { isRouteErrorResponse, Link } from "react-router";
import { useLang, useMessages } from "~/i18n/context";
import { homePath } from "~/lib/paths";

export function ErrorPage({ error }: { error?: unknown }) {
  const lang = useLang();
  const t = useMessages().app;
  const notFound = error === undefined || (isRouteErrorResponse(error) && error.status === 404);
  const offline = !notFound && typeof navigator !== "undefined" && !navigator.onLine;
  const title = notFound ? t.notFound : offline ? t.offline : t.error;
  return (
    <div className="px-5 pt-16 pb-24 sm:px-10">
      <title>{`${title} · frikit`}</title>
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] sm:text-[2rem]">{title}</h1>
      {offline && <p className="mt-2 max-w-xl text-pretty text-muted-foreground">{t.offlineHint}</p>}
      <Link viewTransition to={homePath(lang)} className="mt-4 inline-block underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground">
        {t.goHome}
      </Link>
    </div>
  );
}
