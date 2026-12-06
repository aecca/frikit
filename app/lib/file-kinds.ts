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
