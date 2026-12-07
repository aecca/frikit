export type Phase = "focus" | "short" | "long";

export type PomodoroSettings = {
  focusMinutes: number;
  shortMinutes: number;
  longMinutes: number;
  longEvery: number;
  autoBreaks: boolean;
  autoFocus: boolean;
};

export const defaultSettings: PomodoroSettings = {
  focusMinutes: 25,
  shortMinutes: 5,
  longMinutes: 15,
  longEvery: 4,
  autoBreaks: true,
  autoFocus: false,
};

export type Countdown = { endsAt: number | null; leftMs: number };

export type Pomodoro = Countdown & { phase: Phase; done: number };

export type Stopwatch = { startedAt: number | null; baseMs: number; laps: number[] };

export type Ended = { phase: Phase; at: number };

export const maxTimerMs = (99 * 3600 + 59 * 60 + 59) * 1000;

export function phaseMinutes(phase: Phase, settings: PomodoroSettings) {
  if (phase === "focus") return settings.focusMinutes;
  return phase === "short" ? settings.shortMinutes : settings.longMinutes;
}

export function withPhaseMinutes(settings: PomodoroSettings, phase: Phase, minutes: number): PomodoroSettings {
  if (phase === "focus") return { ...settings, focusMinutes: minutes };
  return phase === "short" ? { ...settings, shortMinutes: minutes } : { ...settings, longMinutes: minutes };
}

export function phaseMs(phase: Phase, settings: PomodoroSettings) {
  return phaseMinutes(phase, settings) * 60_000;
}

export function newPomodoro(settings: PomodoroSettings): Pomodoro {
  return { phase: "focus", done: 0, endsAt: null, leftMs: phaseMs("focus", settings) };
}

export function leftMs(countdown: Countdown, now: number) {
  return countdown.endsAt === null ? countdown.leftMs : Math.max(0, countdown.endsAt - now);
}

export function isRunning(countdown: Countdown) {
  return countdown.endsAt !== null;
}

export function startCountdown<T extends Countdown>(countdown: T, now: number): T {
  if (countdown.endsAt !== null || countdown.leftMs <= 0) return countdown;
  return { ...countdown, endsAt: now + countdown.leftMs };
}

export function pauseCountdown<T extends Countdown>(countdown: T, now: number): T {
  if (countdown.endsAt === null) return countdown;
  return { ...countdown, endsAt: null, leftMs: Math.max(0, countdown.endsAt - now) };
}

export function phaseAfter(phase: Phase, done: number, settings: PomodoroSettings): Phase {
  if (phase !== "focus") return "focus";
  return done > 0 && done % settings.longEvery === 0 ? "long" : "short";
}

export function advancePomodoro(state: Pomodoro, settings: PomodoroSettings, now: number) {
  let current = state;
  const ended: Ended[] = [];
  while (current.endsAt !== null && current.endsAt <= now) {
    const at = current.endsAt;
    const done = current.phase === "focus" ? current.done + 1 : current.done;
    const phase = phaseAfter(current.phase, done, settings);
    const length = phaseMs(phase, settings);
    const auto = phase === "focus" ? settings.autoFocus : settings.autoBreaks;
    ended.push({ phase: current.phase, at });
    current = { phase, done, leftMs: length, endsAt: auto ? at + length : null };
  }
  return { state: current, ended };
}

export function switchPhase(state: Pomodoro, phase: Phase, settings: PomodoroSettings): Pomodoro {
  return { ...state, phase, endsAt: null, leftMs: phaseMs(phase, settings) };
}

export function resizePhase(state: Pomodoro, previous: PomodoroSettings, next: PomodoroSettings): Pomodoro {
  if (state.endsAt !== null || state.leftMs !== phaseMs(state.phase, previous)) return state;
  return { ...state, leftMs: phaseMs(state.phase, next) };
}

export function advanceTimer(state: Countdown, now: number) {
  if (state.endsAt === null || state.endsAt > now) return { state, ended: null };
  return { state: { endsAt: null, leftMs: 0 }, ended: state.endsAt };
}

export function elapsedMs(watch: Stopwatch, now: number) {
  return watch.baseMs + (watch.startedAt === null ? 0 : Math.max(0, now - watch.startedAt));
}

export function startWatch(watch: Stopwatch, now: number): Stopwatch {
  return watch.startedAt === null ? { ...watch, startedAt: now } : watch;
}

export function pauseWatch(watch: Stopwatch, now: number): Stopwatch {
  return watch.startedAt === null ? watch : { ...watch, startedAt: null, baseMs: elapsedMs(watch, now) };
}

export function addLap(watch: Stopwatch, now: number): Stopwatch {
  return { ...watch, laps: [...watch.laps, elapsedMs(watch, now)] };
}

export function lapRows(laps: number[]) {
  return laps.map((total, index) => ({ number: index + 1, lap: total - (index > 0 ? laps[index - 1] : 0), total })).reverse();
}

export function splitDuration(ms: number) {
  const seconds = Math.round(Math.max(0, ms) / 1000);
  return { hours: Math.floor(seconds / 3600), minutes: Math.floor((seconds % 3600) / 60), seconds: seconds % 60 };
}

export function joinDuration(hours: number, minutes: number, seconds: number) {
  return Math.min(maxTimerMs, ((hours * 60 + minutes) * 60 + seconds) * 1000);
}

function two(value: number) {
  return String(value).padStart(2, "0");
}

export function formatClock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return hours > 0 ? `${two(hours)}:${two(minutes)}:${two(seconds)}` : `${two(minutes)}:${two(seconds)}`;
}

export function formatStopwatch(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const hundredths = Math.floor((safe % 1000) / 10);
  const clock = `${two(minutes)}:${two(seconds)}.${two(hundredths)}`;
  return hours > 0 ? `${hours}:${clock}` : clock;
}
