import { useEffect, type ReactNode } from "react";
import { Links, Meta, Outlet, Scripts, ScrollRestoration, useLocation, useNavigate } from "react-router";
import { startAgent } from "~/lib/agent";
import { countryScript } from "~/lib/country";
import { markHydrated } from "~/lib/entrance";
import { htmlLang, langFromPath, localPath } from "~/lib/paths";
import { keptScript } from "~/lib/place";
import { cloudflareBeacon } from "~/lib/project";
import { syncColorSchemeOnStorage, themeStorageKey } from "~/lib/theme";
import type { Route } from "./+types/root";
import "./app.css";

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
];

const agentTrial: string | undefined = import.meta.env.VITE_WEBMCP_TRIAL;
const googleSiteVerification: string | undefined = import.meta.env.VITE_GOOGLE_SITE_VERIFICATION;
const bingSiteVerification: string | undefined = import.meta.env.VITE_BING_SITE_VERIFICATION;

const railScript = `try{if(${keptScript}.getItem("frikit:sidebar")==="rail")document.documentElement.dataset.sidebar="rail"}catch(e){}`;
const themeScript = `try{var s=${keptScript}.getItem(${JSON.stringify(themeStorageKey)});if(s==="light"||s==="dark")document.querySelector('meta[name="color-scheme"]').content=s;}catch(e){}`;
const offlineScript = `(function(){function s(){document.documentElement.toggleAttribute("data-offline",!navigator.onLine)}s();addEventListener("online",s);addEventListener("offline",s)})()`;

export function Layout({ children }: { children: ReactNode }) {
  const lang = langFromPath(useLocation().pathname);
  return (
    <html lang={htmlLang[lang]} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="color-scheme" content="light dark" suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: railScript }} />
        <script dangerouslySetInnerHTML={{ __html: countryScript }} />
        <script dangerouslySetInnerHTML={{ __html: offlineScript }} />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff" />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#121110" />
        <link rel="manifest" href={localPath(lang, "manifest.webmanifest")} />
        {agentTrial && <meta httpEquiv="origin-trial" content={agentTrial} />}
        {googleSiteVerification && <meta name="google-site-verification" content={googleSiteVerification} />}
        {bingSiteVerification && <meta name="msvalidate.01" content={bingSiteVerification} />}
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
        {cloudflareBeacon && (
          <script
            defer
            crossOrigin="anonymous"
            src="https://static.cloudflareinsights.com/beacon.min.js"
            data-cf-beacon={JSON.stringify({ token: cloudflareBeacon, spa: true })}
          />
        )}
      </body>
    </html>
  );
}

export default function App() {
  const navigate = useNavigate();

  useEffect(() => syncColorSchemeOnStorage(), []);

  useEffect(() => markHydrated(), []);

  useEffect(() => {
    startAgent((path) => navigate(path));
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js");
    void navigator.serviceWorker.ready.then((registration) => {
      const loaded = performance.getEntriesByType("resource").map((entry) => entry.name);
      registration.active?.postMessage({ type: "keep", page: window.location.pathname, urls: loaded });
    });
  }, [navigate]);

  return <Outlet />;
}

export function HydrateFallback() {
  return null;
}
