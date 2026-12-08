import { describe, expect, it } from "vitest";
import { addUses, partOfCache, shownBytes, shownOtherBytes, sizeOf, toolOfModel, type StorageUse } from "./storage";

function use(part: StorageUse["part"], bytes: number, extra: Partial<StorageUse> = {}): StorageUse {
  return { part, bytes, items: 1, tools: [], names: [], ...extra };
}

describe("partOfCache", () => {
  it("sends the vendor cache to models, the share cache to files and the versioned cache to offline pages", () => {
    expect(partOfCache("vendor")).toBe("models");
    expect(partOfCache("share")).toBe("files");
    expect(partOfCache("3f9a1c2b7d0e")).toBe("offline");
    expect(partOfCache("transformers-cache")).toBe("models");
  });
});

describe("toolOfModel", () => {
  it("names the tool behind each model, with or without an encoded @", () => {
    expect(toolOfModel("https://frikit.app/vendor/isnet-general-use-int8%4071eff23/model_quantized.onnx.0")).toBe("remove-background");
    expect(toolOfModel("https://frikit.app/vendor/whisper-base-timestamped-onnx@608c49e/encoder_model_quantized.onnx")).toBe("audio-transcribe");
    expect(toolOfModel("/vendor/ppocr-v5-latin-rec%4089d3a50/inference.onnx")).toBe("image-to-text");
    expect(toolOfModel("/vendor/swin2sr-compressed-sr-x4-48%407d3f224/model.onnx.1")).toBe("image-upscale");
  });

  it("leaves the runtime and other files without a tool", () => {
    expect(toolOfModel("/vendor/onnxruntime-web%401.31.1/ort-wasm-simd-threaded.wasm")).toBeUndefined();
    expect(toolOfModel("/vendor/index.json")).toBeUndefined();
    expect(toolOfModel("/assets/app.js")).toBeUndefined();
  });
});

describe("addUses", () => {
  it("returns every part once, in a fixed order, adding bytes and keeping tools unique", () => {
    const parts = addUses([
      use("models", 40, { tools: ["remove-background"] }),
      use("offline", 5),
      use("models", 10, { tools: ["remove-background", "audio-transcribe"] }),
      use("draft", 3, { names: ["folleto.pdf"] }),
    ]);
    expect(parts.map((part) => part.part)).toEqual(["offline", "models", "files", "draft"]);
    expect(parts[1]).toEqual({ part: "models", bytes: 50, items: 2, tools: ["remove-background", "audio-transcribe"], names: [] });
    expect(parts[2]).toEqual({ part: "files", bytes: 0, items: 0, tools: [], names: [] });
    expect(parts[3].names).toEqual(["folleto.pdf"]);
  });
});

describe("sizeOf", () => {
  it("adds the bytes of buffers, blobs and text inside a saved record", () => {
    const record = {
      fileName: "a.pdf",
      baseBytes: new Uint8Array(1000),
      extraSources: [new Uint8Array(200), new Uint8Array(50)],
      annotations: [{ kind: "image", dataUrl: "x".repeat(30) }],
      savedAt: 1,
    };
    expect(sizeOf(record)).toBe(5 + 1000 + 250 + 5 + 30);
    expect(sizeOf(new Blob(["abcd"]))).toBe(4);
    expect(sizeOf(null)).toBe(0);
  });
});

describe("shownBytes", () => {
  it("adds the other space only when it is at least 256 KB and 1% of the total", () => {
    const uses = [use("offline", 4_000_000), use("models", 0)];
    expect(shownOtherBytes({ usageBytes: 4_100_000, otherBytes: 100_000, uses })).toBe(0);
    expect(shownBytes({ usageBytes: 4_100_000, otherBytes: 100_000, uses })).toBe(4_000_000);
    expect(shownOtherBytes({ usageBytes: 4_300_000, otherBytes: 300_000, uses })).toBe(300_000);
    expect(shownBytes({ usageBytes: 4_300_000, otherBytes: 300_000, uses })).toBe(4_300_000);
    expect(shownOtherBytes({ usageBytes: 900_000_000, otherBytes: 300_000, uses })).toBe(0);
  });
});
