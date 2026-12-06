import { describe, expect, it } from "vitest";
import { formatClock, formatStopwatch } from "./logic";

describe("pomodoro-timer formatting logic", () => {
  it("formats MM:SS, HH:MM:SS, and centisecond stopwatch strings accurately", () => {
    expect(formatClock(1500)).toBe("25:00");
    expect(formatClock(65)).toBe("01:05");
    expect(formatClock(3661)).toBe("01:01:01");
    expect(formatClock(-5)).toBe("00:00");
    expect(formatStopwatch(65_430)).toBe("01:05.43");
  });
});
