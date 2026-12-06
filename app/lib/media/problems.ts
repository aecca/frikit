import type { MediaProblem } from "./types";

type Kind = "video" | "audio";

export type Texts = Record<"browser" | "unreadable", Record<Kind, string>> &
  Record<Exclude<MediaProblem, "browser" | "unreadable"> | "audioDropped", string>;

export function mediaProblem(texts: Texts, problem: MediaProblem, kind: Kind) {
  return problem === "browser" || problem === "unreadable" ? texts[problem][kind] : texts[problem];
}
