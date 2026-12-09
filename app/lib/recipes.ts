import type { Messages } from "~/i18n/es";
import { byView, shownIn } from "./country";
import type { Plan } from "./plan";
import { toolById } from "./registry";
import type { ToolId } from "./types";

export type RecipeId = keyof Messages["recipes"]["names"];

export type Recipe = Plan & { id: RecipeId };

export const recipes: Recipe[] = [
  { id: "photos-to-pdf", steps: ["images-to-pdf", "pdf-compress"], size: { value: 1, unit: "MB", bytes: 1_000_000 } },
  { id: "iphone-photos", steps: ["heic-to-jpg", "images-to-pdf"] },
  { id: "scanned-pdf", steps: ["pdf-ocr", "pdf-compress"] },
  { id: "xml-invoices", steps: ["invoice-xml", "pdf-merge"] },
  { id: "voice-notes", steps: ["audio-merge", "audio-transcribe"] },
  { id: "video-audio", steps: ["video-to-mp3", "audio-trim"] },
];

export function recipesFrom(id: ToolId) {
  return recipes.filter((recipe) => recipe.steps[0] === id);
}

export function recipePlaces(recipe: Recipe) {
  return byView((view) => recipe.steps.every((step) => shownIn(toolById(step), view))).find((place) => place.value);
}
