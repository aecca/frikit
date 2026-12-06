import { describe, expect, it } from "vitest";
import en from "~/i18n/en";
import es from "~/i18n/es";
import pt from "~/i18n/pt";
import { type FileKind, fileKinds } from "./file-kinds";
import { createIntentIndex, understand } from "./intent";
import { tools } from "./registry";
import type { ToolId } from "./types";

const catalogs = { es, pt, en };

function indexFor(lang: keyof typeof catalogs) {
  const messages = catalogs[lang];
  return createIntentIndex(tools.map((tool) => ({ tool, ...messages.tools[tool.id] })));
}

const spanish = indexFor("es");

describe("understand", () => {
  it("turns a request into the tool that does it", () => {
    expect(understand(spanish, "Quita el fondo de una foto").steps).toEqual(["remove-background"]);
    expect(understand(spanish, "Pasa una nota de voz a texto").steps).toEqual(["audio-transcribe"]);
    expect(understand(spanish, "pasar mis fotos a pdf").steps).toEqual(["images-to-pdf"]);
    expect(understand(spanish, "pdf a jpg").steps).toEqual(["pdf-to-images"]);
    expect(understand(spanish, "quitarle la contraseña a un pdf").steps).toEqual(["pdf-unlock"]);
    expect(understand(spanish, "ponerle contraseña al pdf").steps).toEqual(["pdf-protect"]);
    expect(understand(spanish, "foto para el dni").steps).toEqual(["id-photo"]);
    expect(understand(spanish, "validar ruc").steps).toEqual(["ruc"]);
  });

  it("plans several steps in the order they are asked", () => {
    expect(understand(spanish, "junta estos PDF y comprímelos").steps).toEqual(["pdf-merge", "pdf-compress"]);
    expect(understand(spanish, "convierte estas imagenes a pdf y luego comprimelo").steps).toEqual(["images-to-pdf", "pdf-compress"]);
    expect(understand(spanish, "comprimir y unir pdf").steps).toEqual(["pdf-compress", "pdf-merge"]);
  });

  it("reads a size limit as a compression step", () => {
    const intent = understand(spanish, "fotos de iphone a jpg y que pesen menos de 500 KB");
    expect(intent.steps).toEqual(["heic-to-jpg", "image-compress"]);
    expect(intent.size).toEqual({ value: 500, unit: "KB", bytes: 500_000 });
    expect(understand(spanish, "junta estos pdf y que pese menos de 2,5 MB").size).toEqual({ value: 2.5, unit: "MB", bytes: 2_500_000 });
    expect(understand(spanish, "convertir 10 kilos a libras").size).toBeUndefined();
  });

  it("reads the pages to keep", () => {
    const intent = understand(spanish, "Saca las páginas 2 a 5 de un PDF");
    expect(intent.steps).toEqual(["pdf-split"]);
    expect(intent.pages).toBe("2-5");
    expect(understand(spanish, "separa las hojas 1, 3 y 7 del pdf").pages).toBe("1, 3, 7");
  });

  it("lists the options instead of guessing when the request is vague", () => {
    const unir = understand(spanish, "unir");
    expect(unir.steps).toEqual([]);
    expect(unir.matches).toEqual(expect.arrayContaining(["pdf-merge", "video-merge", "audio-merge"]));
    expect(understand(spanish, "pdf").steps).toEqual([]);
    expect(unir.kindOnly).toBe(false);
    expect(understand(spanish, "pdf").kindOnly).toBe(false);
  });

  it("says so when no tool does the action, only the same kind of file", () => {
    const rotate = understand(spanish, "girar un video");
    expect(rotate.steps).toEqual([]);
    expect(rotate.kindOnly).toBe(true);
    expect(rotate.matches).toEqual(expect.arrayContaining(["video-compress"]));
    expect(understand(spanish, "hola").kindOnly).toBe(false);
  });

  it("uses the kind of the files already chosen", () => {
    expect(understand(spanish, "comprimir", ["image"]).steps).toEqual(["image-compress"]);
    expect(understand(spanish, "comprimir", ["pdf"]).steps).toEqual(["pdf-compress"]);
    expect(understand(spanish, "convertir a pdf", ["image"]).steps).toEqual(["images-to-pdf"]);
  });

  it("understands the example shown for each kind of file chosen, in each language", () => {
    const expected: Record<FileKind, ToolId> = {
      pdf: "pdf-split",
      image: "remove-background",
      video: "video-to-mp3",
      audio: "audio-transcribe",
      xml: "invoice-xml",
    };
    for (const lang of ["es", "pt", "en"] as const) {
      const index = indexFor(lang);
      for (const kind of fileKinds) {
        const example = catalogs[lang].home.ask.fileExamples[kind];
        expect(understand(index, example, [kind]).steps, `${lang}: ${example}`).toEqual([expected[kind]]);
      }
    }
  });

  it("understands Portuguese and English", () => {
    const portuguese = indexFor("pt");
    expect(understand(portuguese, "Remova o fundo de uma foto").steps).toEqual(["remove-background"]);
    expect(understand(portuguese, "junte estes PDF e comprima").steps).toEqual(["pdf-merge", "pdf-compress"]);
    const english = indexFor("en");
    expect(understand(english, "merge pdfs then compress under 1 mb").steps).toEqual(["pdf-merge", "pdf-compress"]);
    expect(understand(english, "Extract pages 2 to 5 from a PDF").pages).toBe("2-5");
    expect(understand(english, "Turn a voice note into text").steps).toEqual(["audio-transcribe"]);
  });

  it("extracts image width and target format parameters", () => {
    const resized = understand(spanish, "redimensionar foto a 1200 px");
    expect(resized.steps).toEqual(["image-resize"]);
    expect(resized.width).toBe(1200);

    const converted = understand(spanish, "convertir imagen a webp");
    expect(converted.steps).toEqual(["image-convert"]);
    expect(converted.format).toBe("webp");

    const englishFmt = understand(indexFor("en"), "convert photo to png");
    expect(englishFmt.format).toBe("png");
  });
});
