import { describe, expect, it } from "vitest";
import { formatTime, parseTime } from "./time";

describe("formatTime", () => {
  it("writes minutes and seconds with the locale's decimal separator", () => {
    expect(formatTime(65.3, "es-PE", 1)).toBe("1:05.3");
    expect(formatTime(65.3, "es-ES", 1)).toBe("1:05,3");
    expect(formatTime(65.3, "pt-BR", 1)).toBe("1:05,3");
    expect(formatTime(65.3, "en-US", 1)).toBe("1:05.3");
  });

  it("adds hours only when needed", () => {
    expect(formatTime(0, "en-US")).toBe("0:00");
    expect(formatTime(3725, "en-US")).toBe("1:02:05");
  });

  it("rounds before splitting so it never writes 60 seconds", () => {
    expect(formatTime(59.96, "en-US", 1)).toBe("1:00.0");
    expect(formatTime(119.999, "en-US")).toBe("2:00");
  });

  it("treats negative values as zero", () => {
    expect(formatTime(-3, "en-US", 1)).toBe("0:00.0");
  });
});

describe("parseTime", () => {
  it("reads seconds, minutes and hours", () => {
    expect(parseTime("12")).toBe(12);
    expect(parseTime("1:05")).toBe(65);
    expect(parseTime("1:02:05")).toBe(3725);
  });

  it("accepts a dot or a comma before the tenths", () => {
    expect(parseTime("1:05.5")).toBe(65.5);
    expect(parseTime("1:05,5")).toBe(65.5);
    expect(parseTime(" 7,25 ")).toBe(7.25);
  });

  it("rejects anything that is not a time", () => {
    expect(parseTime("")).toBeNull();
    expect(parseTime("abc")).toBeNull();
    expect(parseTime("1:")).toBeNull();
    expect(parseTime("1:75")).toBeNull();
    expect(parseTime("1:2:3:4")).toBeNull();
    expect(parseTime("-5")).toBeNull();
  });
});
