import type { Span } from "~/lib/media/timeline";
import { type Container, containers, type MediaInfo, type Recipe } from "~/lib/media/types";

const lowestBitrate = 300_000;

export function outputContainer(container: Container | null): Container {
  return container && containers[container].video ? container : "mp4";
}

export function trimRecipe(info: MediaInfo, [start, end]: Span, withAudio: boolean): Recipe {
  const container = outputContainer(info.container);
  const recipe: Recipe = { container, video: {}, trim: { start, end } };
  if (!withAudio) recipe.audio = false;
  if ((container === "webm" || container === "mkv") && start > 0) {
    const bitrate = info.video?.bitrate;
    recipe.video = bitrate ? { bitrate: Math.max(lowestBitrate, Math.round(bitrate)) } : { quality: "high" };
  }
  return recipe;
}
