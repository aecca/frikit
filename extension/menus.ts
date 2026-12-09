import type { Target } from "../app/lib/extension-channel";
import { openableTypes } from "../app/lib/file-kinds";
import type { MenuContext, MenuItem } from "./chrome";

export type Source = "image" | "video" | "audio" | "pdf" | "file" | "text" | "page";

export type Action = { source: Source; tool: Target; title: string };

export const actions: Action[] = [
  { source: "image", tool: "remove-background", title: "removeBackground" },
  { source: "image", tool: "image-convert", title: "convertFormat" },
  { source: "image", tool: "image-compress", title: "compress" },
  { source: "image", tool: "image-to-text", title: "extractText" },
  { source: "image", tool: "home", title: "otherTool" },
  { source: "pdf", tool: "pdf-compress", title: "compressPdf" },
  { source: "pdf", tool: "pdf-merge", title: "mergePdf" },
  { source: "pdf", tool: "pdf-word", title: "pdfToWord" },
  { source: "pdf", tool: "pdf-editor", title: "editPdf" },
  { source: "pdf", tool: "home", title: "otherTool" },
  { source: "file", tool: "home", title: "openInFrikit" },
  { source: "video", tool: "video-convert", title: "convert" },
  { source: "video", tool: "video-to-mp3", title: "toMp3" },
  { source: "video", tool: "home", title: "otherTool" },
  { source: "audio", tool: "audio-convert", title: "toMp3" },
  { source: "audio", tool: "audio-transcribe", title: "toText" },
  { source: "audio", tool: "home", title: "otherTool" },
  { source: "text", tool: "word-counter", title: "countWords" },
  { source: "text", tool: "case-converter", title: "changeCase" },
  { source: "text", tool: "text-cleaner", title: "cleanText" },
  { source: "page", tool: "site-inspector", title: "inspectSite" },
  { source: "page", tool: "seo-preview", title: "seoPreview" },
];

const contexts: Record<Source, MenuContext> = {
  image: "image",
  video: "video",
  audio: "audio",
  pdf: "link",
  file: "link",
  text: "selection",
  page: "page",
};

const webPages = ["https://*/*", "http://*/*"];

export function linkPatterns(extensions: string[]) {
  return extensions
    .flatMap((extension) => [extension, extension.toUpperCase()])
    .flatMap((extension) => [`*://*/*.${extension}`, `*://*/*.${extension}?*`]);
}

const otherFiles = [...new Set(Object.values(openableTypes).flat())].map((extension) => extension.slice(1)).filter((extension) => extension !== "pdf");

const links: Partial<Record<Source, string[]>> = { pdf: linkPatterns(["pdf"]), file: linkPatterns(otherFiles) };

export function idOf(action: Action) {
  return `${action.source}:${action.tool}`;
}

export function actionFor(id: string | number) {
  return actions.find((action) => idOf(action) === id);
}

function placement(source: Source): Omit<MenuItem, "id"> {
  const targets = links[source];
  return {
    contexts: [contexts[source]],
    ...(targets && { targetUrlPatterns: targets }),
    ...(source === "page" && { documentUrlPatterns: webPages }),
  };
}

export function menuItems(title: (name: string) => string): MenuItem[] {
  return actions.flatMap((action) => {
    const item: MenuItem = { id: idOf(action), title: title(action.title), ...placement(action.source) };
    const grouped = action.tool === "home" && actions.some((other) => other.source === action.source && other.tool !== "home");
    return grouped ? [{ id: `${action.source}:line`, type: "separator", ...placement(action.source) }, item] : [item];
  });
}
