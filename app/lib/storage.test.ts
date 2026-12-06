import { describe, expect, it } from "vitest";
import { classifyCacheName } from "./storage";

describe("storage cache classification", () => {
  it("classifies offline shell, AI model, and generic cache buckets", () => {
    expect(classifyCacheName("frikit-a1b2c3")).toBe("offlineApp");
    expect(classifyCacheName("transformers-cache")).toBe("aiModels");
    expect(classifyCacheName("onnx-models-v1")).toBe("aiModels");
    expect(classifyCacheName("share")).toBe("other");
  });
});
