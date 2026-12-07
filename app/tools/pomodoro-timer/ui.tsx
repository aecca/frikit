import { cn } from "cn";
import { type ReactNode, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { FlagIcon, PauseIcon, PlayIcon, RotateCcwIcon, Volume2Icon, VolumeXIcon, XIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, Panel, PanelGroup, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { askNotifications, chime, type Notice, notificationPermission, notify, type Permission, prepareSound, startTicker } from "./alerts";
import {
  addLap,
  advancePomodoro,
  advanceTimer,
  type Countdown,
  defaultSettings,
  elapsedMs,
  formatClock,
  formatStopwatch,
  isRunning,
  joinDuration,
  lapRows,
  leftMs,
  newPomodoro,
  pauseCountdown,
  pauseWatch,
  type Phase,
  phaseMinutes,
  phaseMs,
  type Pomodoro,
  type PomodoroSettings,
  resizePhase,
  splitDuration,
  startCountdown,
  startWatch,
  type Stopwatch,
  switchPhase,
  withPhaseMinutes,
} from "./logic";

type Tab = "pomodoro" | "stopwatch" | "timer";

type Timer = Countdown & { totalMs: number };

type Clocks = { pomodoro: Pomodoro; timer: Timer; watch: Stopwatch };

type Alert = Notice & { at: number; notified: boolean };

const phases: Phase[] = ["focus", "short", "long"];

const presets = [1, 5, 10, 15, 30, 60];

const radius = 92;

const circumference = 2 * Math.PI * radius;

function initialClocks(): Clocks {
  return {
    pomodoro: newPomodoro(defaultSettings),
    timer: { totalMs: 5 * 60_000, endsAt: null, leftMs: 5 * 60_000 },
    watch: { startedAt: null, baseMs: 0, laps: [] },
  };
}

function Ring({ fraction, color, children }: { fraction: number; color: string; children: ReactNode }) {
  return (
    <div className="relative grid size-60 place-items-center">
      <svg viewBox="0 0 220 220" className="size-full -rotate-90" aria-hidden>
        <circle cx="110" cy="110" r={radius} fill="none" stroke="var(--muted)" strokeWidth="10" />
        <circle
          cx="110"
          cy="110"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - Math.min(1, Math.max(0, fraction)))}
          className="transition-[stroke-dashoffset] duration-300 motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute grid justify-items-center gap-1">{children}</div>
    </div>
  );
}

function WholeField({
  label,
  unit,
  value,
  min,
  max,
  disabled,
  inline = false,
  onCommit,
}: {
  label: string;
  unit?: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  inline?: boolean;
  onCommit: (value: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const parsed = Number.parseInt(draft.trim(), 10);
    setDraft(null);
    if (Number.isFinite(parsed)) onCommit(Math.min(max, Math.max(min, parsed)));
  };
  return (
    <div className={cn("min-w-0", inline ? "flex items-center justify-between gap-3" : "grid gap-1.5")}>
      <Label htmlFor={id} className={cn("font-normal", inline ? "text-sm leading-snug" : "text-xs text-muted-foreground")}>
        {label}
      </Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          value={draft ?? String(value)}
          onChange={(event) => setDraft(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") commit();
            if (event.key === "Escape") setDraft(null);
          }}
          className={cn("h-9 tabular-nums", inline && "w-16 text-right")}
        />
        {unit && <span className="w-[4.5rem] text-xs text-muted-foreground">{unit}</span>}
      </div>
    </div>
  );
}

export default function PomodoroTimer({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["pomodoro-timer"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [tab, setTab] = useState<Tab>("pomodoro");
  const [muted, setMuted] = useState(false);
  const [settings, setSettings] = useState<PomodoroSettings>(defaultSettings);
  const [clocks, setClocks] = useState<Clocks>(initialClocks);
  const [now, setNow] = useState(0);
  const [permission, setPermission] = useState<Permission>("default");
  const [alert, setAlert] = useState<Alert | null>(null);
  const [hidden, setHidden] = useState(false);
  const latest = useRef(clocks);
  const asked = useRef(false);
  const savedTitle = useRef<string | null>(null);
  const shownTitle = useRef<string | null>(null);

  const { pomodoro, timer, watch } = clocks;
  const running = isRunning(pomodoro) || isRunning(timer) || watch.startedAt !== null;

  function update(change: (current: Clocks) => Clocks) {
    latest.current = change(latest.current);
    setClocks(latest.current);
  }

  const announce = useEffectEvent((notice: Notice, at: number) => {
    if (!muted) chime();
    const current = notificationPermission();
    setPermission(current);
    void notify(notice);
    setAlert({ ...notice, at, notified: current === "granted" });
  });

  const tick = useEffectEvent(() => {
    const at = Date.now();
    setNow(at);
    setHidden(document.hidden);
    const current = latest.current;
    const pomodoroStep = advancePomodoro(current.pomodoro, settings, at);
    const timerStep = advanceTimer(current.timer, at);
    if (pomodoroStep.ended.length === 0 && timerStep.ended === null) return;
    update((clocks) => ({ ...clocks, pomodoro: pomodoroStep.state, timer: { ...clocks.timer, ...timerStep.state } }));
    const last = pomodoroStep.ended.at(-1);
    if (timerStep.ended !== null && (!last || timerStep.ended >= last.at)) {
      announce({ title: t.notices.timerDone, body: t.notices.timerBody(formatClock(current.timer.totalMs)) }, timerStep.ended);
    } else if (last) {
      const next = pomodoroStep.state.phase;
      announce(
        { title: last.phase === "focus" ? t.notices.focusDone : t.notices.breakDone, body: t.notices.next[next](phaseMinutes(next, settings)) },
        last.at,
      );
    }
  });

  useEffect(() => {
    setPermission(notificationPermission());
  }, []);

  const flashing = alert !== null && hidden && !alert.notified;
  const ticking = running || flashing;
  useEffect(() => {
    if (!ticking) return;
    tick();
    return startTicker(250, () => tick());
  }, [ticking]);

  const watchRunning = watch.startedAt !== null;
  useEffect(() => {
    if (tab !== "stopwatch" || !watchRunning) return;
    let frame = 0;
    const loop = () => {
      setNow(Date.now());
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [tab, watchRunning]);

  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  const pomodoroLeft = leftMs(pomodoro, now);
  const timerLeft = leftMs(timer, now);
  const watchElapsed = elapsedMs(watch, now);

  let title: string | null = null;
  if (flashing && alert && Math.floor((now - alert.at) / 1000) % 2 === 0) title = alert.title;
  else if (isRunning(pomodoro) && (tab === "pomodoro" || !isRunning(timer))) title = `${formatClock(pomodoroLeft)} · ${t.phases[pomodoro.phase]}`;
  else if (isRunning(timer)) title = `${formatClock(timerLeft)} · ${t.modes.timer}`;
  else if (watchRunning) title = `${formatStopwatch(watchElapsed).replace(/\.\d+$/, "")} · ${t.modes.stopwatch}`;

  useEffect(() => {
    if (title === null) {
      if (savedTitle.current !== null && document.title === shownTitle.current) document.title = savedTitle.current;
      savedTitle.current = null;
      shownTitle.current = null;
      return;
    }
    if (savedTitle.current === null || document.title !== shownTitle.current) savedTitle.current = document.title;
    document.title = title;
    shownTitle.current = title;
  }, [title]);

  useEffect(
    () => () => {
      if (savedTitle.current !== null && document.title === shownTitle.current) document.title = savedTitle.current;
    },
    [],
  );

  function prepareAlerts() {
    prepareSound();
    if (asked.current || permission !== "default") return;
    asked.current = true;
    void askNotifications().then(setPermission);
  }

  function togglePomodoro() {
    const at = Date.now();
    setNow(at);
    if (isRunning(latest.current.pomodoro)) {
      update((current) => ({ ...current, pomodoro: pauseCountdown(current.pomodoro, at) }));
      return;
    }
    prepareAlerts();
    setAlert(null);
    update((current) => ({ ...current, pomodoro: startCountdown(current.pomodoro, at) }));
  }

  function toggleTimer() {
    const at = Date.now();
    setNow(at);
    if (isRunning(latest.current.timer)) {
      update((current) => ({ ...current, timer: pauseCountdown(current.timer, at) }));
      return;
    }
    prepareAlerts();
    setAlert(null);
    update((current) => ({
      ...current,
      timer: startCountdown(current.timer.leftMs > 0 ? current.timer : { ...current.timer, leftMs: current.timer.totalMs }, at),
    }));
  }

  function toggleWatch() {
    const at = Date.now();
    setNow(at);
    update((current) => ({ ...current, watch: current.watch.startedAt === null ? startWatch(current.watch, at) : pauseWatch(current.watch, at) }));
  }

  function changeSettings(next: PomodoroSettings) {
    update((current) => ({ ...current, pomodoro: resizePhase(current.pomodoro, settings, next) }));
    setSettings(next);
  }

  function setTimerTotal(totalMs: number) {
    update((current) => ({ ...current, timer: { totalMs, endsAt: null, leftMs: totalMs } }));
  }

  const timeFormat = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" });
  const duration = splitDuration(timer.totalMs);
  const laps = lapRows(watch.laps);

  let alertsHint = t.alerts.granted(!muted);
  if (permission === "default") alertsHint = t.alerts.ask;
  if (permission === "denied") alertsHint = t.alerts.denied(!muted);
  if (permission === "unsupported") alertsHint = t.alerts.unsupported(!muted);

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="items-center gap-6">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <SegmentedControl
            aria-label={t.modeLabel}
            value={tab}
            onValueChange={setTab}
            options={[
              { value: "pomodoro", label: t.modes.pomodoro },
              { value: "stopwatch", label: t.modes.stopwatch },
              { value: "timer", label: t.modes.timer },
            ]}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t.toggleSound}
            aria-pressed={!muted}
            onClick={() => setMuted((value) => !value)}
          >
            {muted ? <VolumeXIcon /> : <Volume2Icon />}
          </Button>
        </div>

        {tab === "pomodoro" && (
          <div className="grid justify-items-center gap-5 py-4">
            <Ring fraction={pomodoroLeft / phaseMs(pomodoro.phase, settings)} color={pomodoro.phase === "focus" ? "var(--brand)" : "var(--chart-1)"}>
              <span className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{t.phases[pomodoro.phase]}</span>
              <output className="font-mono text-5xl font-semibold tracking-tight tabular-nums">{formatClock(pomodoroLeft)}</output>
              <span className="text-xs text-muted-foreground">{t.done(pomodoro.done)}</span>
            </Ring>
            <div className="flex flex-wrap justify-center gap-2">
              <MainButton size="lg" onClick={togglePomodoro}>
                {isRunning(pomodoro) ? <PauseIcon /> : <PlayIcon />}
                {isRunning(pomodoro) ? t.pause : t.start}
              </MainButton>
              <Button
                variant="outline"
                size="lg"
                onClick={() => update((current) => ({ ...current, pomodoro: switchPhase(current.pomodoro, current.pomodoro.phase, settings) }))}
              >
                <RotateCcwIcon />
                {t.reset}
              </Button>
            </div>
          </div>
        )}

        {tab === "stopwatch" && (
          <div className="grid w-full max-w-md justify-items-center gap-5 py-4">
            <output className="font-mono text-6xl font-semibold tracking-tight tabular-nums">{formatStopwatch(watchElapsed)}</output>
            <div className="flex flex-wrap justify-center gap-2">
              <MainButton size="lg" onClick={toggleWatch}>
                {watchRunning ? <PauseIcon /> : <PlayIcon />}
                {watchRunning ? t.pause : t.start}
              </MainButton>
              <Button
                variant="outline"
                size="lg"
                disabled={!watchRunning}
                onClick={() => {
                  const at = Date.now();
                  setNow(at);
                  update((current) => ({ ...current, watch: addLap(current.watch, at) }));
                }}
              >
                <FlagIcon />
                {t.lap}
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => update((current) => ({ ...current, watch: { startedAt: null, baseMs: 0, laps: [] } }))}
              >
                <RotateCcwIcon />
                {t.reset}
              </Button>
            </div>
          </div>
        )}

        {tab === "timer" && (
          <div className="grid justify-items-center gap-5 py-4">
            <Ring fraction={timer.totalMs > 0 ? timerLeft / timer.totalMs : 0} color="var(--brand)">
              <output className="font-mono text-5xl font-semibold tracking-tight tabular-nums">{formatClock(timerLeft)}</output>
            </Ring>
            <div className="flex flex-wrap justify-center gap-2">
              <MainButton size="lg" disabled={timer.totalMs <= 0} onClick={toggleTimer}>
                {isRunning(timer) ? <PauseIcon /> : <PlayIcon />}
                {isRunning(timer) ? t.pause : t.start}
              </MainButton>
              <Button variant="outline" size="lg" onClick={() => setTimerTotal(timer.totalMs)}>
                <RotateCcwIcon />
                {t.reset}
              </Button>
            </div>
          </div>
        )}

        {alert && tab !== "stopwatch" && (
          <div role="status" className="flex max-w-md items-center gap-2 rounded-lg border bg-card py-1.5 pr-1.5 pl-3 text-sm">
            <p className="grid text-pretty">
              <span className="font-medium">{t.endedAt(alert.title, timeFormat.format(alert.at))}</span>
              <span className="text-muted-foreground">{alert.body}</span>
            </p>
            <Button variant="ghost" size="icon-xs" aria-label={t.dismiss} onClick={() => setAlert(null)}>
              <XIcon />
            </Button>
          </div>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        {tab === "pomodoro" && (
          <>
            <PanelGroup label={t.lengthsHeading}>
              <div className="grid gap-2">
                {phases.map((phase) => (
                  <WholeField
                    key={phase}
                    inline
                    label={t.phases[phase]}
                    unit={t.minutesUnit}
                    value={phaseMinutes(phase, settings)}
                    min={1}
                    max={phase === "focus" ? 180 : 120}
                    onCommit={(value) => changeSettings(withPhaseMinutes(settings, phase, value))}
                  />
                ))}
                <WholeField
                  inline
                  label={t.longEvery}
                  unit={t.pomodorosUnit}
                  value={settings.longEvery}
                  min={1}
                  max={12}
                  onCommit={(value) => changeSettings({ ...settings, longEvery: value })}
                />
              </div>
              <div className="grid gap-2.5 pt-1">
                <Label className="flex w-fit items-center gap-2 text-sm leading-snug font-normal">
                  <Checkbox checked={settings.autoBreaks} onCheckedChange={(checked) => changeSettings({ ...settings, autoBreaks: checked === true })} />
                  {t.autoBreaks}
                </Label>
                <Label className="flex w-fit items-center gap-2 text-sm leading-snug font-normal">
                  <Checkbox checked={settings.autoFocus} onCheckedChange={(checked) => changeSettings({ ...settings, autoFocus: checked === true })} />
                  {t.autoFocus}
                </Label>
              </div>
            </PanelGroup>
            <PanelGroup label={t.phaseHeading}>
              <div className="flex flex-wrap gap-1.5">
                {phases.map((phase) => (
                  <Button
                    key={phase}
                    variant={pomodoro.phase === phase ? "default" : "outline"}
                    size="sm"
                    aria-pressed={pomodoro.phase === phase}
                    onClick={() => update((current) => ({ ...current, pomodoro: switchPhase(current.pomodoro, phase, settings) }))}
                  >
                    {t.phases[phase]}
                  </Button>
                ))}
              </div>
            </PanelGroup>
          </>
        )}

        {tab === "timer" && (
          <PanelGroup label={t.durationHeading}>
            <div className="grid grid-cols-3 gap-2">
              <WholeField
                label={t.units.hours}
                value={duration.hours}
                min={0}
                max={99}
                disabled={isRunning(timer)}
                onCommit={(value) => setTimerTotal(joinDuration(value, duration.minutes, duration.seconds))}
              />
              <WholeField
                label={t.units.minutes}
                value={duration.minutes}
                min={0}
                max={59}
                disabled={isRunning(timer)}
                onCommit={(value) => setTimerTotal(joinDuration(duration.hours, value, duration.seconds))}
              />
              <WholeField
                label={t.units.seconds}
                value={duration.seconds}
                min={0}
                max={59}
                disabled={isRunning(timer)}
                onCommit={(value) => setTimerTotal(joinDuration(duration.hours, duration.minutes, value))}
              />
            </div>
            <div role="group" aria-label={t.presets} className="flex flex-wrap gap-1.5">
              {presets.map((minutes) => (
                <Button
                  key={minutes}
                  variant={timer.totalMs === minutes * 60_000 ? "default" : "outline"}
                  size="sm"
                  disabled={isRunning(timer)}
                  onClick={() => setTimerTotal(minutes * 60_000)}
                >
                  {minutes} min
                </Button>
              ))}
            </div>
          </PanelGroup>
        )}

        {tab === "stopwatch" && (
          <PanelGroup label={t.lapsHeading} value={laps.length > 0 ? String(laps.length) : undefined}>
            {laps.length === 0 ? (
              <p className="text-sm text-pretty text-muted-foreground">{t.noLaps}</p>
            ) : (
              <div className="max-h-[22rem] overflow-auto rounded-lg border bg-card">
                <table className="w-full font-mono text-xs tabular-nums">
                  <thead className="sticky top-0 bg-card text-muted-foreground">
                    <tr className="border-b">
                      <th scope="col" className="px-3 py-2 text-left font-normal">
                        #
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-normal">
                        {t.lapColumn}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-normal">
                        {t.totalColumn}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {laps.map((row) => (
                      <tr key={row.number} className="border-b last:border-b-0">
                        <td className="px-3 py-2 text-muted-foreground">{row.number}</td>
                        <td className="px-3 py-2 text-right font-semibold">{formatStopwatch(row.lap)}</td>
                        <td className="px-3 py-2 text-right">{formatStopwatch(row.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PanelGroup>
        )}

        {tab !== "stopwatch" && <p className="text-xs text-pretty text-muted-foreground">{alertsHint}</p>}
      </Panel>
    </Workspace>
  );
}
