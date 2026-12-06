import { bitrateOf, type Target } from "~/lib/media/audio-conversion";
import { clipOffsets, sameSignature } from "~/lib/media/join";
import type { JoinAudio, JoinRecipe, MediaInfo, MediaProblem, MediaSignature } from "~/lib/media/types";

export type Track = { info: MediaInfo; signature: MediaSignature };
export type Blocked = { index: number; problem: MediaProblem };
type AudioMergePlan = { copy: boolean; recipe: JoinRecipe; blocked: Blocked[] };

export const pauses = [0, 0.5, 1, 2] as const;
export type Pause = (typeof pauses)[number];

const codecs = { mp3: "mp3", m4a: "aac", wav: "pcm-s16" } as const satisfies Record<Target, JoinAudio["codec"]>;

export function mergedLength(tracks: Track[], gap: number) {
  return clipOffsets(
    tracks.map((track) => track.info.duration),
    gap,
  ).total;
}

export function audioMergePlan(tracks: Track[], target: Target, gap: number, capable: boolean): AudioMergePlan {
  const same = tracks.length > 0 && sameSignature(tracks.map((track) => track.signature.audio));
  if (gap === 0 && same && tracks[0].info.audio?.codec === codecs[target]) {
    return { copy: true, recipe: { container: target, audio: "copy" }, blocked: [] };
  }
  const blocked: Blocked[] = [];
  tracks.forEach((track, index) => {
    if (!track.info.audio) blocked.push({ index, problem: "no-audio" });
    else if (!capable) blocked.push({ index, problem: "browser" });
    else if (!track.info.audio.canDecode) blocked.push({ index, problem: "audio-codec" });
  });
  const stereo = tracks.some((track) => (track.info.audio?.channels ?? 1) > 1);
  const bitrate = bitrateOf({ target, level: "high" }, stereo ? 2 : 1);
  const audio: JoinAudio = bitrate ? { codec: codecs[target], bitrate } : { codec: codecs[target] };
  return { copy: false, recipe: gap > 0 ? { container: target, audio, gap } : { container: target, audio }, blocked };
}
