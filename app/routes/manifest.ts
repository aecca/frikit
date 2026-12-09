import { allMessages } from "~/i18n/all.server";
import { openableTypes } from "~/lib/file-kinds";
import { homePath, langFromRequest, localPath } from "~/lib/paths";
import { toolHref, tools } from "~/lib/registry";
import { categories } from "~/lib/types";
import type { Route } from "./+types/manifest";

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const messages = allMessages[lang];
  const shortcuts = categories
    .slice(0, 4)
    .flatMap((category) => tools.find((tool) => tool.category === category) ?? [])
    .map((tool) => ({ name: messages.tools[tool.id].name, url: toolHref(tool, lang) }));
  const manifest = {
    id: "/",
    name: "frikit",
    short_name: "frikit",
    description: messages.app.homeDescription,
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
        files: [
          {
            name: "files",
            accept: [
              "application/pdf",
              "image/*",
              "video/*",
              "audio/*",
              "application/xml",
              "text/xml",
              "application/zip",
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              "text/csv",
              "application/json",
              ".heic",
              ".heif",
              ".docx",
              ".xlsx",
              ".csv",
              ".zip",
              ".svg",
              ".yaml",
              ".yml",
              ".toml",
              ".sql",
              ".sqlite",
              ".db",
              ".geojson",
              ".gpx",
              ".kml",
              ".srt",
              ".vtt",
              ".md",
            ],
          },
        ],
      },
    },
    file_handlers: [{ action: homePath(lang), accept: openableTypes }],
    launch_handler: { client_mode: "navigate-existing" },
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json" } });
}
