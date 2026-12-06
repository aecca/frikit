import { describe, expect, it } from "vitest";
import { unlockedName } from "./logic";

describe("unlockedName", () => {
  it("adds a suffix in each language", () => {
    expect(unlockedName("Estado de cuenta.pdf", "es")).toBe("Estado de cuenta-desbloqueado.pdf");
    expect(unlockedName("extrato.PDF", "pt")).toBe("extrato-desbloqueado.pdf");
    expect(unlockedName("statement", "en")).toBe("statement-unlocked.pdf");
  });
});
