import { describe, expect, it } from "vitest";
import { assessMemory, estimateModelRamMb, isLowMemoryDevice } from "./memory";

describe("memory assessment", () => {
  it("reports ok on desktop with ample RAM and normal heap", () => {
    const result = assessMemory({ deviceMemoryGb: 8, heapUsedMb: 120, heapLimitMb: 2048, coarsePointer: false }, 180);
    expect(result.level).toBe("ok");
  });

  it("warns as tight on 4 GB devices for medium local models", () => {
    const result = assessMemory({ deviceMemoryGb: 4, coarsePointer: false }, 140);
    expect(result.level).toBe("tight");
    expect(result.reason).toBe("lowRam");
    expect(isLowMemoryDevice({ deviceMemoryGb: 4, coarsePointer: false })).toBe(true);
  });

  it("escalates to critical on 4 GB devices for heavy workloads or on <= 2 GB devices", () => {
    expect(assessMemory({ deviceMemoryGb: 4, coarsePointer: false }, 280)).toMatchObject({
      level: "critical",
      reason: "lowRam",
    });
    expect(assessMemory({ deviceMemoryGb: 2, coarsePointer: false }, 90)).toMatchObject({
      level: "critical",
      reason: "lowRam",
    });
  });

  it("detects high JS heap pressure independently of deviceMemory", () => {
    expect(assessMemory({ heapUsedMb: 700, heapLimitMb: 1000, coarsePointer: false }, 100)).toMatchObject({
      level: "tight",
      reason: "highHeap",
      heapPercent: 70,
    });
    expect(assessMemory({ heapUsedMb: 850, heapLimitMb: 1000, coarsePointer: false }, 100)).toMatchObject({
      level: "critical",
      reason: "highHeap",
      heapPercent: 85,
    });
  });

  it("flags heavy workloads on touch/mobile devices when deviceMemory is unavailable", () => {
    expect(assessMemory({ coarsePointer: true }, 180)).toMatchObject({ level: "tight", reason: "mobileHeavy" });
    expect(assessMemory({ coarsePointer: true }, 80).level).toBe("ok");
  });

  it("estimates ONNX runtime RAM conservatively from model byte size", () => {
    expect(estimateModelRamMb(undefined)).toBe(120);
    expect(estimateModelRamMb(40 * 1048576)).toBe(140);
    expect(estimateModelRamMb(10 * 1048576)).toBe(90);
  });
});
