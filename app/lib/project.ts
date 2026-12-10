import type { DataPath } from "./country-data";

export const repoUrl = "https://github.com/aecca/frikit";

export function dataFileUrl(path: DataPath) {
  return `${repoUrl}/blob/HEAD/data/${path}`;
}

export function dataFolderUrl(folder: string) {
  return `${repoUrl}/tree/HEAD/data/${folder}`;
}

export const author = { name: "Andy Ecca", url: "https://github.com/aecca", x: { handle: "@aecca_", url: "https://x.com/aecca_" } };

export const sponsor = { name: "Ecomiq", url: "https://ecomiq.pe", logo: "/sponsors/ecomiq.svg", darkLogo: "/sponsors/ecomiq-inverse.svg" };

export const coffeeUrl: string | null = null;

export const cloudflareBeacon: string | undefined = import.meta.env.VITE_CF_BEACON_TOKEN;
