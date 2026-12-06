import { useState } from "react";
import { useBrowserValue } from "./browser";

export type MemorySignals = {
  deviceMemoryGb?: number;
  heapUsedMb?: number;
  heapLimitMb?: number;
  coarsePointer: boolean;
};

export type MemoryLevel = "ok" | "tight" | "critical";
export type MemoryReason = "lowRam" | "highHeap" | "mobileHeavy";

export type MemoryAssessment = {
  level: MemoryLevel;
  reason?: MemoryReason;
  deviceMemoryGb?: number;
  heapPercent?: number;
  neededMb: number;
};

type PerformanceWithMemory = Performance & {
  memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
};

type NavigatorWithMemory = Navigator & {
  deviceMemory?: number;
};

export function readMemorySignals(): MemorySignals {
  if (typeof navigator === "undefined") return { coarsePointer: false };
  const deviceMemoryGb = (navigator as NavigatorWithMemory).deviceMemory;
  const mem = typeof performance !== "undefined" ? (performance as PerformanceWithMemory).memory : undefined;
  const heapUsedMb = mem && mem.usedJSHeapSize > 0 ? Math.round(mem.usedJSHeapSize / 1048576) : undefined;
  const heapLimitMb = mem && mem.jsHeapSizeLimit > 0 ? Math.round(mem.jsHeapSizeLimit / 1048576) : undefined;
  const coarsePointer = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  return { deviceMemoryGb, heapUsedMb, heapLimitMb, coarsePointer };
}

export function isLowMemoryDevice(signals = readMemorySignals()) {
  return signals.deviceMemoryGb !== undefined && signals.deviceMemoryGb <= 4;
}

export function estimateModelRamMb(modelBytes?: number) {
  if (!modelBytes || modelBytes <= 0) return 120;
  return Math.max(90, Math.round((modelBytes / 1048576) * 3.5));
}

export function assessMemory(signals: MemorySignals, neededMb: number): MemoryAssessment {
  const heapPercent =
    signals.heapUsedMb !== undefined && signals.heapLimitMb && signals.heapLimitMb > 0
      ? Math.round((signals.heapUsedMb / signals.heapLimitMb) * 100)
      : undefined;

  if (signals.deviceMemoryGb !== undefined && signals.deviceMemoryGb <= 2) {
    return { level: "critical", reason: "lowRam", deviceMemoryGb: signals.deviceMemoryGb, heapPercent, neededMb };
  }
  if (heapPercent !== undefined && heapPercent >= 80) {
    return { level: "critical", reason: "highHeap", deviceMemoryGb: signals.deviceMemoryGb, heapPercent, neededMb };
  }
  if (signals.deviceMemoryGb !== undefined && signals.deviceMemoryGb <= 4 && neededMb >= 250) {
    return { level: "critical", reason: "lowRam", deviceMemoryGb: signals.deviceMemoryGb, heapPercent, neededMb };
  }
  if (signals.deviceMemoryGb !== undefined && signals.deviceMemoryGb <= 4 && neededMb >= 80) {
    return { level: "tight", reason: "lowRam", deviceMemoryGb: signals.deviceMemoryGb, heapPercent, neededMb };
  }
  if (heapPercent !== undefined && heapPercent >= 65) {
    return { level: "tight", reason: "highHeap", deviceMemoryGb: signals.deviceMemoryGb, heapPercent, neededMb };
  }
  if (signals.coarsePointer && neededMb >= 140) {
    return { level: "tight", reason: "mobileHeavy", deviceMemoryGb: signals.deviceMemoryGb, heapPercent, neededMb };
  }
  return { level: "ok", deviceMemoryGb: signals.deviceMemoryGb, heapPercent, neededMb };
}

const serverFallback: MemorySignals = { coarsePointer: false };

export function useMemoryCheck(neededMb: number): MemoryAssessment {
  const [read] = useState(() => {
    let signals: MemorySignals | undefined;
    return () => (signals ??= readMemorySignals());
  });
  const signals = useBrowserValue(read, serverFallback);
  return assessMemory(signals, neededMb);
}
