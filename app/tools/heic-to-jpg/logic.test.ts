import { describe, expect, it } from "vitest";
import { uniqueNames } from "~/lib/files";
import { jpgName } from "./logic";

describe("jpgName", () => {
  it("keeps the name and changes the extension", () => {
    expect(jpgName("IMG_0001.HEIC")).toBe("IMG_0001.jpg");
    expect(jpgName("foto.heif")).toBe("foto.jpg");
    expect(jpgName("viaje.a.cusco.heic")).toBe("viaje.a.cusco.jpg");
  });

  it("adds the extension when there is none", () => {
    expect(jpgName("IMG_0001")).toBe("IMG_0001.jpg");
  });

  it("keeps names apart in the zip when two photos end up with the same one", () => {
    const names = ["IMG_0001.HEIC", "IMG_0001.heif", "img_0001.heic"].map(jpgName);
    expect(uniqueNames(names)).toEqual(["IMG_0001.jpg", "IMG_0001 (2).jpg", "img_0001 (3).jpg"]);
  });
});
