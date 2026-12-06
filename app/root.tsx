import { useEffect, type ReactNode } from "react";
import {
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  isRouteErrorResponse,
  useLocation,
  useNavigate,
} from "react-router";
import { Shell } from "~/components/shell";
import { startAgent } from "~/lib/agent";
import { ui } from "~/lib/i18n";
import { homePath, langFromPath, localPath } from "~/lib/paths";
import type { Route } from "./+types/root";
import "./app.css";

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
];

const htmlLang = { es: "es", pt: "pt-BR", en: "en" } as const;

const agentTrial: string | undefined = import.meta.env.VITE_WEBMCP_TRIAL;

export function Layout({ children }: { children: ReactNode }) {
  const lang = langFromPath(useLocation().pathname);
  return (
    <html lang={htmlLang[lang]}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content="#fafaf7" />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#151312" />
        <link rel="manifest" href={localPath(lang, "manifest.webmanifest")} />
        {agentTrial && <meta httpEquiv="origin-trial" content={agentTrial} />}
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  const lang = langFromPath(useLocation().pathname);
  const navigate = useNavigate();

  useEffect(() => {
    startAgent((path) => navigate(path));
  }, [navigate]);

  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js");
    navigator.serviceWorker.ready.then((registration) => {
      const loaded = performance.getEntriesByType("resource").map((entry) => entry.name);
      registration.active?.postMessage({ type: "keep", page: window.location.pathname, urls: loaded });
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = htmlLang[lang];
  }, [lang]);

  return <Outlet />;
}

export function HydrateFallback() {
  return null;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const lang = langFromPath(useLocation().pathname);
  const t = ui[lang];
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const offline = !notFound && typeof navigator !== "undefined" && !navigator.onLine;
  const title = notFound ? t.notFound : offline ? t.offline : t.error;
  return (
    <Shell lang={lang}>
      <title>{`${title} · frikit`}</title>
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em] sm:text-[2rem]">{title}</h1>
      {offline && <p className="mt-2 max-w-xl text-pretty text-muted-foreground">{t.offlineHint}</p>}
      <Link to={homePath(lang)} className="mt-4 inline-block underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground">
        {t.goHome}
      </Link>
    </Shell>
  );
}
