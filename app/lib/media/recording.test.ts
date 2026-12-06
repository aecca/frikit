import { describe, expect, it } from "vitest";
import { extensionOfType, pickType, recordingName, Stopwatch } from "./recording";

describe("Stopwatch", () => {
  it("counts only the time it runs", () => {
    const watch = new Stopwatch();
    expect(watch.read(0)).toBe(0);
    watch.start(1000);
    expect(watch.read(3500)).toBe(2.5);
    watch.pause(4000);
    expect(watch.read(9000)).toBe(3);
    watch.start(10_000);
    expect(watch.read(11_000)).toBe(4);
  });

  it("ignores repeated starts and pauses", () => {
    const watch = new Stopwatch();
    watch.pause(500);
    watch.start(1000);
    watch.start(2000);
    watch.pause(3000);
    watch.pause(8000);
    expect(watch.read(9000)).toBe(2);
  });
});

describe("pickType", () => {
  const types = ["audio/webm;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/mp4"];

  it("takes the first type the browser records", () => {
    expect(pickType(types, (type) => type.startsWith("audio/mp4"))).toBe("audio/mp4;codecs=mp4a.40.2");
    expect(pickType(types, () => true)).toBe("audio/webm;codecs=opus");
  });

  it("lets the browser choose when it supports none", () => {
    expect(pickType(types, () => false)).toBe("");
  });
});

describe("extensionOfType", () => {
  it("names recordings by their container", () => {
    expect(extensionOfType("audio/webm;codecs=opus", false)).toBe("webm");
    expect(extensionOfType("audio/mp4", false)).toBe("m4a");
    expect(extensionOfType("video/mp4;codecs=avc1,mp4a.40.2", true)).toBe("mp4");
    expect(extensionOfType("audio/ogg; codecs=opus", false)).toBe("ogg");
    expect(extensionOfType("", true)).toBe("webm");
  });
});

describe("recordingName", () => {
  it("adds the date and time in every language", () => {
    const date = new Date(2026, 11, 5, 9, 7);
    expect(recordingName("grabacion", date, "mp3")).toBe("grabacion-2026-12-05-0907.mp3");
    expect(recordingName("gravacao", date, "m4a")).toBe("gravacao-2026-12-05-0907.m4a");
    expect(recordingName("recording", new Date(2026, 0, 31, 23, 59), "mp4")).toBe("recording-2026-01-31-2359.mp4");
  });
});
