import { tools } from "~/lib/catalog.server";
import { ui } from "~/lib/i18n";
import { homePath, langFromRequest, localPath, toolPath } from "~/lib/paths";
import { categories } from "~/lib/types";
import type { Route } from "./+types/manifest";

const opens = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "video/mp4": [".mp4", ".m4v"],
  "video/quicktime": [".mov"],
  "video/webm": [".webm"],
  "audio/mpeg": [".mp3"],
  "audio/mp4": [".m4a"],
  "audio/wav": [".wav"],
  "audio/ogg": [".ogg", ".opus"],
  "application/xml": [".xml"],
};

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const t = ui[lang];
  const shortcuts = categories
    .slice(0, 4)
    .flatMap((category) => tools.find((tool) => tool.category === category) ?? [])
    .map((tool) => ({ name: tool.name[lang], url: toolPath(lang, tool.slug[lang]) }));
  const manifest = {
    id: "/",
    name: "frikit",
    short_name: "frikit",
    description: t.homeDescription,
    lang,
    start_url: homePath(lang),
    scope: "/",
    display: "standalone",
    background_color: "#fafaf7",
    theme_color: "#fafaf7",
    icons: [
      { src: "/favicon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts,
    share_target: {
      action: localPath(lang, "_share"),
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        files: [{ name: "files", accept: ["application/pdf", "image/*", "video/*", "audio/*", "application/xml", "text/xml"] }],
      },
    },
    file_handlers: [{ action: homePath(lang), accept: opens }],
    launch_handler: { client_mode: "navigate-existing" },
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json" } });
}
