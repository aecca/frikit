import { bitrateOf } from "~/lib/media/audio-conversion";
import { extensionOfType } from "~/lib/media/recording";
import type { Recipe } from "~/lib/media/types";

export type VoiceTarget = "mp3" | "m4a";
export type MicProblem = "unsupported" | "denied" | "system" | "missing" | "busy" | "failed";
export type DeviceLike = { deviceId: string; groupId: string; kind: string; label: string };
export type Mic = { id: string; label: string };

export const voiceTargets: readonly VoiceTarget[] = ["mp3", "m4a"];
export const voiceTypes = ["audio/webm;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];

const virtual = new Set(["default", "communications"]);

export function levelOf(samples: Float32Array) {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const value of samples) sum += value * value;
  const rms = Math.sqrt(sum / samples.length);
  if (rms <= 0) return 0;
  return Math.min(1, Math.max(0, (20 * Math.log10(rms) + 60) / 60));
}

export function micProblem(error: unknown): MicProblem {
  const name = error instanceof Error ? error.name : "";
  const message = error instanceof Error ? error.message : "";
  if (name === "NotAllowedError" || name === "SecurityError") return /system/i.test(message) ? "system" : "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "failed";
}

export function micChoices(devices: DeviceLike[], fallback: (index: number) => string): Mic[] {
  return devices
    .filter((device) => device.kind === "audioinput" && !virtual.has(device.deviceId))
    .map((device, index) => ({ id: device.deviceId, label: device.label || fallback(index + 1) }));
}

export function defaultMic(devices: DeviceLike[], choices: Mic[]) {
  const preferred = devices.find((device) => device.kind === "audioinput" && device.deviceId === "default");
  const twin = preferred && devices.find((device) => device.groupId === preferred.groupId && !virtual.has(device.deviceId));
  return choices.find((choice) => choice.id === twin?.deviceId)?.id ?? choices[0]?.id ?? "";
}

export function voiceRecipe(target: VoiceTarget, recordedType: string): Recipe {
  if (target === "m4a" && extensionOfType(recordedType, false) === "m4a") return { container: "m4a", audio: {} };
  const bitrate = bitrateOf({ target, level: "high" }, 1) ?? undefined;
  return { container: target, audio: { codec: target === "mp3" ? "mp3" : "aac", bitrate, channels: 1 } };
}
