import { describe, expect, it } from "vitest";
import { exportFormat, outputName } from "./logic";

describe("format", () => {
  it("keeps transparency in PNG whatever was chosen", () => {
    expect(exportFormat("transparent", "jpeg")).toBe("png");
    expect(exportFormat("white", "jpeg")).toBe("jpeg");
    expect(exportFormat("color", "png")).toBe("png");
  });
});

describe("outputName", () => {
  it("names the cutout in each language with the right extension", () => {
    expect(outputName("producto.jpeg", "png", "sin-fondo")).toBe("producto-sin-fondo.png");
    expect(outputName("produto.png", "jpeg", "sem-fundo")).toBe("produto-sem-fundo.jpg");
    expect(outputName("shoe.webp", "jpeg", "no-background")).toBe("shoe-no-background.jpg");
    expect(outputName("sin extension", "png", "sin-fondo")).toBe("sin extension-sin-fondo.png");
  });
});
