import { baseName } from "~/lib/files";
import { type Container, containers, type MediaInfo, type MediaProblem, type Recipe } from "~/lib/media/types";

type MutePlan = { recipe: Recipe; name: string } | { problem: MediaProblem } | { silent: true };

const keep: readonly Container[] = ["mp4", "mov", "webm", "mkv"];

export function mutePlan(info: MediaInfo, name: string, suffix: string): MutePlan {
  if (!info.video) return { problem: "no-video" };
  if (!info.audio) return { silent: true };
  const container = info.container && keep.includes(info.container) ? info.container : "mp4";
  return {
    recipe: { container, audio: false, copyOnly: true },
    name: `${baseName(name)}${suffix}.${containers[container].extension}`,
  };
}
