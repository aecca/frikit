import { describe, expect, it } from "vitest";
import { vendorUrl } from "./vendor";

describe("vendorUrl", () => {
  it("asks for the path the host serves without a redirect", () => {
    expect(vendorUrl("onnxruntime-web@1.31.1/ort-wasm-simd-threaded.wasm")).toBe("/vendor/onnxruntime-web%401.31.1/ort-wasm-simd-threaded.wasm");
    expect(vendorUrl("index.json")).toBe("/vendor/index.json");
  });
});
