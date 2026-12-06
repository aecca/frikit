import { describe, expect, it } from "vitest";
import { checkPasswords } from "./logic";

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
