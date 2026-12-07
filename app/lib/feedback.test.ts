import { describe, expect, it } from "vitest";
import { readVote, saveVote } from "./feedback";

describe("tool feedback vote", () => {
  it("has no vote before the person answers", () => {
    expect(readVote("pdf-merge")).toBeNull();
  });

  it("keeps the last answer for each tool", () => {
    saveVote("pdf-compress", "no");
    saveVote("pdf-compress", "yes");
    saveVote("image-compress", "no");
    expect(readVote("pdf-compress")).toBe("yes");
    expect(readVote("image-compress")).toBe("no");
  });
});
