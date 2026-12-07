import { describe, expect, it } from "vitest";
import {
  addLap,
  advancePomodoro,
  advanceTimer,
  defaultSettings,
  elapsedMs,
  formatClock,
  formatStopwatch,
  joinDuration,
  lapRows,
  leftMs,
  maxTimerMs,
  newPomodoro,
  pauseCountdown,
  pauseWatch,
  type PomodoroSettings,
  resizePhase,
  splitDuration,
  startCountdown,
  startWatch,
  switchPhase,
} from "./logic";

const t0 = Date.UTC(2026, 11, 7, 15, 0, 0);
const minute = 60_000;

describe("pomodoro countdown", () => {
  it("counts from the clock, so a ten-minute gap leaves fifteen minutes", () => {
    const running = startCountdown(newPomodoro(defaultSettings), t0);
    const { state, ended } = advancePomodoro(running, defaultSettings, t0 + 10 * minute);
    expect(ended).toEqual([]);
    expect(formatClock(leftMs(state, t0 + 10 * minute))).toBe("15:00");
    expect(formatClock(leftMs(state, t0 + 10 * minute + 400))).toBe("15:00");
    expect(formatClock(leftMs(state, t0 + 10 * minute + 1000))).toBe("14:59");
  });

  it("pauses and resumes without losing time", () => {
    let state = startCountdown(newPomodoro(defaultSettings), t0);
    state = pauseCountdown(state, t0 + 4 * minute);
    expect(leftMs(state, t0 + 60 * minute)).toBe(21 * minute);
    state = startCountdown(state, t0 + 60 * minute);
    expect(leftMs(state, t0 + 61 * minute)).toBe(20 * minute);
  });

  it("starts the break by itself and waits for the next pomodoro", () => {
    const running = startCountdown(newPomodoro(defaultSettings), t0);
    const first = advancePomodoro(running, defaultSettings, t0 + 26 * minute);
    expect(first.ended).toEqual([{ phase: "focus", at: t0 + 25 * minute }]);
    expect(first.state).toMatchObject({ phase: "short", done: 1, endsAt: t0 + 30 * minute });
    expect(leftMs(first.state, t0 + 26 * minute)).toBe(4 * minute);

    const later = advancePomodoro(first.state, defaultSettings, t0 + 90 * minute);
    expect(later.ended).toEqual([{ phase: "short", at: t0 + 30 * minute }]);
    expect(later.state).toEqual({ phase: "focus", done: 1, endsAt: null, leftMs: 25 * minute });
  });

  it("catches up on every period missed while the computer slept", () => {
    const settings: PomodoroSettings = { ...defaultSettings, longEvery: 2, autoFocus: true };
    const running = startCountdown(newPomodoro(settings), t0);
    const { state, ended } = advancePomodoro(running, settings, t0 + 69 * minute);
    expect(ended.map((period) => period.phase)).toEqual(["focus", "short", "focus"]);
    expect(ended.map((period) => (period.at - t0) / minute)).toEqual([25, 30, 55]);
    expect(state).toMatchObject({ phase: "long", done: 2, endsAt: t0 + 70 * minute });
  });

  it("gives a long break every N pomodoros", () => {
    const settings: PomodoroSettings = { ...defaultSettings, longEvery: 3, autoBreaks: true, autoFocus: true };
    let state = startCountdown(newPomodoro(settings), t0);
    const phases: string[] = [];
    for (let now = t0; now <= t0 + 200 * minute; now += minute) {
      const step = advancePomodoro(state, settings, now);
      state = step.state;
      phases.push(...step.ended.map((period) => period.phase));
    }
    expect(phases.slice(0, 7)).toEqual(["focus", "short", "focus", "short", "focus", "long", "focus"]);
  });

  it("stops at zero when a period ends and nothing starts by itself", () => {
    const settings = { ...defaultSettings, autoBreaks: false };
    const running = startCountdown(newPomodoro(settings), t0);
    const { state } = advancePomodoro(running, settings, t0 + 25 * minute);
    expect(state).toEqual({ phase: "short", done: 1, endsAt: null, leftMs: 5 * minute });
  });

  it("applies new lengths to a period that has not started", () => {
    const fresh = newPomodoro(defaultSettings);
    const longer = { ...defaultSettings, focusMinutes: 50 };
    expect(resizePhase(fresh, defaultSettings, longer).leftMs).toBe(50 * minute);
    const running = startCountdown(fresh, t0);
    expect(resizePhase(running, defaultSettings, longer)).toBe(running);
    expect(switchPhase(fresh, "long", defaultSettings)).toMatchObject({ phase: "long", leftMs: 15 * minute, endsAt: null });
  });
});

describe("timer", () => {
  it("ends on time even if the page wakes up late", () => {
    const running = startCountdown({ endsAt: null, leftMs: 5 * minute }, t0);
    expect(advanceTimer(running, t0 + 4 * minute).ended).toBeNull();
    const { state, ended } = advanceTimer(running, t0 + 7 * minute);
    expect(ended).toBe(t0 + 5 * minute);
    expect(state).toEqual({ endsAt: null, leftMs: 0 });
  });

  it("splits and joins any duration", () => {
    expect(splitDuration(5_400_000)).toEqual({ hours: 1, minutes: 30, seconds: 0 });
    expect(joinDuration(0, 2, 30)).toBe(150_000);
    expect(joinDuration(120, 0, 0)).toBe(maxTimerMs);
  });
});

describe("stopwatch", () => {
  it("keeps time across pauses and shows each lap with the total", () => {
    let watch = startWatch({ startedAt: null, baseMs: 0, laps: [] }, t0);
    watch = addLap(watch, t0 + 65_000);
    watch = addLap(watch, t0 + 130_500);
    watch = pauseWatch(watch, t0 + 200_000);
    expect(elapsedMs(watch, t0 + 999_000)).toBe(200_000);
    watch = startWatch(watch, t0 + 300_000);
    expect(elapsedMs(watch, t0 + 310_000)).toBe(210_000);
    expect(lapRows(watch.laps)).toEqual([
      { number: 2, lap: 65_500, total: 130_500 },
      { number: 1, lap: 65_000, total: 65_000 },
    ]);
  });
});

describe("formatting", () => {
  it("writes countdowns rounded up to the second", () => {
    expect(formatClock(25 * minute)).toBe("25:00");
    expect(formatClock(65_000)).toBe("01:05");
    expect(formatClock(3_661_000)).toBe("01:01:01");
    expect(formatClock(-5)).toBe("00:00");
    expect(formatClock(1)).toBe("00:01");
  });

  it("writes the stopwatch with hundredths and hours when needed", () => {
    expect(formatStopwatch(65_430)).toBe("01:05.43");
    expect(formatStopwatch(3_723_450)).toBe("1:02:03.45");
  });
});
