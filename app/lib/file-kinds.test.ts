import { describe, expect, it } from "vitest";
import { fileAccept, isKind, kindsOf } from "./file-kinds";
import { handOff, takeAllFiles, takeFiles } from "./handoff";

const file = (name: string, type = "") => new File([], name, { type });

describe("file kinds", () => {
  it("recognizes files by extension or by type", () => {
    expect(isKind(file("Contrato.PDF"), "pdf")).toBe(true);
    expect(isKind(file("sin-extension", "application/pdf"), "pdf")).toBe(true);
    expect(isKind(file("clip", "video/quicktime"), "video")).toBe(true);
  });

  it("takes iPhone photos as images", () => {
    expect(isKind(file("IMG_0001.HEIC"), "image")).toBe(true);
    expect(isKind(file("foto.heif"), "image")).toBe(true);
    expect(isKind(file("sin-extension", "image/heic"), "image")).toBe(true);
    expect(isKind(file("sin-extension", "image/heif"), "image")).toBe(true);
    expect(kindsOf([file("IMG_0001.heic", "image/heic")])).toEqual(["image"]);
    expect(fileAccept.image.split(",")).toEqual(expect.arrayContaining(["image/heic", "image/heif", ".heic", ".heif"]));
  });

  it("lists every kind a set of files can be", () => {
    expect(kindsOf([file("nota.webm", "video/webm")])).toEqual(["video", "audio"]);
    expect(kindsOf([file("a.jpg"), file("b.pdf")])).toEqual(["pdf", "image"]);
    expect(kindsOf([file("notas.txt", "text/plain")])).toEqual([]);
  });

  it("builds the accept list for file pickers", () => {
    expect(fileAccept.pdf).toBe("application/pdf,.pdf");
    expect(fileAccept.audio.startsWith("audio/*,.mp3")).toBe(true);
  });
});

describe("hand-off", () => {
  it("gives a tool only the files it can open, once", () => {
    handOff([file("a.jpg"), file("b.pdf"), file("c.png")]);
    expect(takeFiles(["image"], true).map((taken) => taken.name)).toEqual(["a.jpg", "c.png"]);
    expect(takeFiles(["image"], true)).toEqual([]);
  });

  it("gives single-file tools the first matching file", () => {
    handOff([file("a.pdf"), file("b.pdf")]);
    expect(takeFiles(["pdf"], false).map((taken) => taken.name)).toEqual(["a.pdf"]);
  });

  it("gives tools that open audio and video both kinds", () => {
    handOff([file("a.mp4", "video/mp4"), file("b.pdf"), file("c.mp3")]);
    expect(takeFiles(["audio", "video"], true).map((taken) => taken.name)).toEqual(["a.mp4", "c.mp3"]);
  });

  it("can hand every file to the home page", () => {
    handOff([file("a.mp3")]);
    expect(takeAllFiles().map((taken) => taken.name)).toEqual(["a.mp3"]);
    expect(takeAllFiles()).toEqual([]);
  });
});
