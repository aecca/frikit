import { describe, expect, it } from "vitest";
import { extensionLabel } from "./types";

describe("extensionLabel", () => {
  it("has readable labels", () => {
    expect(extensionLabel("webm")).toBe("WebM");
    expect(extensionLabel("weba")).toBe("WebM");
    expect(extensionLabel("m4a")).toBe("M4A");
    expect(extensionLabel("mkv")).toBe("MKV");
  });
});
