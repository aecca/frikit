import { allMessages } from "~/i18n/all.server";
import { homePath, langFromRequest, localPath } from "~/lib/paths";
import { toolHref, tools } from "~/lib/registry";
import { categories } from "~/lib/types";
import type { Route } from "./+types/manifest";

const opens = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/avif": [".avif"],
  "image/heic": [".heic", ".heif"],
  "image/svg+xml": [".svg"],
  "video/mp4": [".mp4", ".m4v"],
  "video/quicktime": [".mov"],
  "video/webm": [".webm"],
  "audio/mpeg": [".mp3"],
  "audio/mp4": [".m4a"],
  "audio/wav": [".wav"],
  "audio/ogg": [".ogg", ".opus"],
  "application/xml": [".xml"],
  "application/zip": [".zip"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
  "text/csv": [".csv", ".tsv"],
  "application/json": [".json", ".geojson"],
  "text/yaml": [".yaml", ".yml"],
  "application/toml": [".toml"],
  "application/sql": [".sql"],
  "application/x-sqlite3": [".sqlite", ".sqlite3", ".db"],
  "application/geo+json": [".geojson"],
  "application/gpx+xml": [".gpx"],
  "application/vnd.google-earth.kml+xml": [".kml"],
  "text/vtt": [".vtt", ".srt"],
  "text/markdown": [".md", ".markdown"],
};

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
    file_handlers: [{ action: homePath(lang), accept: opens }],
    launch_handler: { client_mode: "navigate-existing" },
  };
  return new Response(JSON.stringify(manifest), { headers: { "Content-Type": "application/manifest+json" } });
}
