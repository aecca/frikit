import { extensionOf } from "./files";

export const fileKinds = ["pdf", "image", "video", "audio", "xml"] as const;

export type FileKind = (typeof fileKinds)[number];

type FileLike = { name: string; type: string };

const formats: Record<FileKind, { types: string[]; extensions: string[] }> = {
  pdf: { types: ["application/pdf"], extensions: ["pdf"] },
  image: {
    types: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/bmp", "image/heic", "image/heif"],
    extensions: ["jpg", "jpeg", "png", "webp", "gif", "avif", "bmp", "heic", "heif"],
  },
  video: {
    types: ["video/*"],
    extensions: ["mp4", "m4v", "mov", "webm", "mkv", "avi", "3gp", "ogv", "mts", "m2ts", "ts"],
  },
  audio: {
    types: ["audio/*"],
    extensions: ["mp3", "m4a", "m4b", "m4r", "aac", "wav", "ogg", "oga", "opus", "flac", "weba", "webm", "mka"],
  },
  xml: {
    types: ["application/xml", "text/xml", "application/zip", "application/x-zip-compressed"],
    extensions: ["xml", "zip"],
  },
};

function acceptOf(kind: FileKind) {
  const { types, extensions } = formats[kind];
  return [...types, ...extensions.map((extension) => `.${extension}`)].join(",");
}

export const fileAccept: Record<FileKind, string> = {
  pdf: acceptOf("pdf"),
  image: acceptOf("image"),
  video: acceptOf("video"),
  audio: acceptOf("audio"),
  xml: acceptOf("xml"),
};

function typeMatches(type: string, pattern: string) {
  return pattern.endsWith("/*") ? type.startsWith(pattern.slice(0, -1)) : type === pattern;
}

export function isKind(file: FileLike, kind: FileKind) {
  const { types, extensions } = formats[kind];
  return extensions.includes(extensionOf(file.name)) || types.some((pattern) => typeMatches(file.type, pattern));
}

export function kindsOf(files: FileLike[]) {
  return fileKinds.filter((kind) => files.some((file) => isKind(file, kind)));
}

export const openableTypes: Record<string, string[]> = {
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
