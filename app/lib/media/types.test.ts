import { describe, expect, it } from "vitest";
import { extensionLabel, findActiveSubtitle } from "./types";

describe("extensionLabel", () => {
  it("has readable labels", () => {
    expect(extensionLabel("webm")).toBe("WebM");
    expect(extensionLabel("weba")).toBe("WebM");
    expect(extensionLabel("m4a")).toBe("M4A");
    expect(extensionLabel("mkv")).toBe("MKV");
  });

  it("finds active subtitle cues by video timestamp", () => {
    const cues = [
      { start: 0.5, end: 2.2, text: "Primera línea" },
      { start: 3.0, end: 5.0, text: "Segunda\nlínea" },
    ];
    expect(findActiveSubtitle(cues, 0.2)).toBeNull();
    expect(findActiveSubtitle(cues, 1.0)).toBe("Primera línea");
    expect(findActiveSubtitle(cues, 2.5)).toBeNull();
    expect(findActiveSubtitle(cues, 4.1)).toBe("Segunda\nlínea");
  });
});
