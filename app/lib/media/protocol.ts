import type { GifSettings, JoinRecipe, MediaProblem, Recipe } from "./types";

export type MediaRequest = { session: string } & (
  | { type: "inspect"; file: File }
  | { type: "convert"; file: File; recipe: Recipe }
  | { type: "waveform"; file: File; buckets: number }
  | { type: "frames"; file: File; times: number[]; width: number }
  | { type: "gif"; file: File; settings: GifSettings }
  | { type: "signature"; file: File }
  | { type: "join"; files: File[]; recipe: JoinRecipe }
);

export type MediaMessage =
  | { type: "progress"; value: number | null }
  | { type: "stored"; name: string }
  | { type: "peaks"; peaks: Float32Array; progress: number }
  | { type: "frame"; index: number; bitmap: ImageBitmap }
  | { type: "done"; result: unknown }
  | { type: "error"; problem: MediaProblem };

export const storageFolder = "frikit-media";
export const lockPrefix = "frikit-media:";
