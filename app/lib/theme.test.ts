import { describe, expect, it } from "vitest";
import { nextScheme, parseStoredScheme } from "./theme";

describe("theme color-scheme transitions", () => {
  it("parses only explicit light and dark overrides", () => {
    expect(parseStoredScheme("light")).toBe("light");
    expect(parseStoredScheme("dark")).toBe("dark");
    expect(parseStoredScheme("light dark")).toBeNull();
    expect(parseStoredScheme(null)).toBeNull();
    expect(parseStoredScheme("system")).toBeNull();
  });

  it("overrides away from system and clears storage when returning to system", () => {
    // Starting with OS light and no override: toggle pins dark.
    const first = nextScheme(null, "light");
    expect(first).toBe("dark");

    // If OS later changes to dark, toggling away from dark pins light.
    expect(nextScheme(first, "dark")).toBe("light");

    // If OS returns to light while dark is pinned, toggling reverts to system (null).
    expect(nextScheme(first, "light")).toBeNull();
  });

  it("handles OS dark starting state symmetrically", () => {
    const first = nextScheme(null, "dark");
    expect(first).toBe("light");
    expect(nextScheme(first, "dark")).toBeNull();
  });
});
