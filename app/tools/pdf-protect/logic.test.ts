import { describe, expect, it } from "vitest";
import { checkPasswords, protectedName } from "./logic";

describe("protectedName", () => {
  it("adds a suffix in each language", () => {
    expect(protectedName("Contrato.pdf", "es")).toBe("Contrato-protegido.pdf");
    expect(protectedName("contrato.final.pdf", "pt")).toBe("contrato.final-protegido.pdf");
    expect(protectedName("lease.pdf", "en")).toBe("lease-protected.pdf");
  });
});

describe("checkPasswords", () => {
  it("waits for both fields and compares them", () => {
    expect(checkPasswords("", "")).toBe("empty");
    expect(checkPasswords("", "x")).toBe("empty");
    expect(checkPasswords("clave", "")).toBe("pending");
    expect(checkPasswords("clave", "Clave")).toBe("mismatch");
    expect(checkPasswords("clave segura", "clave segura")).toBe("ok");
  });

  it("treats the same accented letter typed two ways as equal", () => {
    expect(checkPasswords("contraseña", "contraseña".normalize("NFD"))).toBe("ok");
  });
});
