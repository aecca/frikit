import { useEffect, useRef, useState } from "react";
import { FlagIcon, PauseIcon, PlayIcon, RotateCcwIcon, Volume2Icon, VolumeXIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, Panel, PanelGroup, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { formatClock, formatStopwatch, playGentleChime } from "./logic";

export default function PomodoroTimer({ lang: _lang }: { lang: Lang }) {
  const texts = useMessages().tools["pomodoro-timer"];
  const t = texts.ui;
  const [tab, setTab] = useState<"pomodoro" | "stopwatch" | "timer">("pomodoro");
  const [muted, setMuted] = useState(false);

  // Pomodoro state
  const [focusMins, setFocusMins] = useState(25);
  const [breakMins, setBreakMins] = useState(5);
  const [phase, setPhase] = useState<"focus" | "break">("focus");
  const [pomoLeft, setPomoLeft] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);
  const [sessions, setSessions] = useState(0);

  // Stopwatch state
  const [swElapsed, setSwElapsed] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);
  const swStartRef = useRef<number>(0);

  // Custom Countdown Timer state
  const [timerTotal, setTimerTotal] = useState(300);
  const [timerLeft, setTimerLeft] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);

  // Pomodoro tick
  useEffect(() => {
    if (!pomoRunning) return;
    const id = window.setInterval(() => {
      setPomoLeft((prev) => {
        if (prev <= 1) {
          if (!muted) playGentleChime();
          if (phase === "focus") {
            setSessions((s) => s + 1);
            setPhase("break");
            return breakMins * 60;
          }
          setPhase("focus");
          return focusMins * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomoRunning, phase, focusMins, breakMins, muted]);

  // Stopwatch tick
  useEffect(() => {
    if (!swRunning) return;
    swStartRef.current = performance.now() - swElapsed;
    const id = window.setInterval(() => {
      setSwElapsed(performance.now() - swStartRef.current);
    }, 33);
    return () => window.clearInterval(id);
  }, [swRunning]);

  // Countdown tick
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          if (!muted) playGentleChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, muted]);

  const totalPhaseSecs = (phase === "focus" ? focusMins : breakMins) * 60;
  const ringFrac = tab === "pomodoro"
    ? totalPhaseSecs > 0 ? pomoLeft / totalPhaseSecs : 0
    : timerTotal > 0 ? timerLeft / timerTotal : 0;
  const radius = 92;
  const circumference = 2 * Math.PI * radius;

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="items-center gap-6">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <SegmentedControl
            aria-label={t.modeLabel}
            value={tab}
            onValueChange={setTab}
            options={[
              { value: "pomodoro", label: "Pomodoro" },
              { value: "stopwatch", label: t.modes.stopwatch },
              { value: "timer", label: t.modes.timer },
            ]}
          />
          <Button variant="ghost" size="icon-sm" aria-label={t.toggleSound} onClick={() => setMuted((m) => !m)}>
            {muted ? <VolumeXIcon /> : <Volume2Icon />}
          </Button>
        </div>

        {tab === "pomodoro" && (
          <div className="grid justify-items-center gap-5 py-4">
            <div className="relative grid size-60 place-items-center">
              <svg viewBox="0 0 220 220" className="size-full -rotate-90" aria-hidden>
                <circle cx="110" cy="110" r={radius} fill="none" stroke="var(--muted)" strokeWidth="10" />
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke={phase === "focus" ? "var(--brand)" : "var(--chart-1)"}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - ringFrac)}
                  className="transition-[stroke-dashoffset] duration-300"
                />
              </svg>
              <div className="absolute grid justify-items-center gap-1">
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {phase === "focus" ? t.focusPhase : t.breakPhase}
                </span>
                <output className="font-mono text-5xl font-semibold tracking-tight tabular-nums">{formatClock(pomoLeft)}</output>
                <span className="text-xs text-muted-foreground">{t.sessionsCount(sessions)}</span>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <MainButton size="lg" onClick={() => setPomoRunning((r) => !r)}>
                {pomoRunning ? <PauseIcon /> : <PlayIcon />}
                {pomoRunning ? t.pause : t.start}
              </MainButton>
              <Button
                variant="outline"
                size="lg"
                onClick={() => {
                  setPomoRunning(false);
                  setPomoLeft((phase === "focus" ? focusMins : breakMins) * 60);
                }}
              >
                <RotateCcwIcon />
                {t.reset}
              </Button>
            </div>
          </div>
        )}

        {tab === "stopwatch" && (
          <div className="grid w-full max-w-md justify-items-center gap-5 py-4">
            <output className="font-mono text-6xl font-semibold tracking-tight tabular-nums">{formatStopwatch(swElapsed)}</output>
            <div className="flex flex-wrap justify-center gap-2">
              <MainButton size="lg" onClick={() => setSwRunning((r) => !r)}>
                {swRunning ? <PauseIcon /> : <PlayIcon />}
                {swRunning ? t.pause : t.start}
              </MainButton>
              <Button variant="outline" size="lg" disabled={!swRunning} onClick={() => setLaps((prev) => [swElapsed, ...prev])}>
                <FlagIcon />
                {t.lap}
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => {
                  setSwRunning(false);
                  setSwElapsed(0);
                  setLaps([]);
                }}
              >
                <RotateCcwIcon />
                {t.reset}
              </Button>
            </div>
            {laps.length > 0 && (
              <div className="max-h-52 w-full overflow-auto rounded-xl border bg-card">
                <table className="w-full text-xs font-mono tabular-nums">
                  <tbody>
                    {laps.map((ms, idx) => (
                      <tr key={`lap-${idx}`} className="border-b last:border-b-0">
                        <td className="px-3 py-2 text-muted-foreground">#{laps.length - idx}</td>
                        <td className="px-3 py-2 text-right font-semibold">{formatStopwatch(ms)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === "timer" && (
          <div className="grid justify-items-center gap-5 py-4">
            <div className="relative grid size-60 place-items-center">
              <svg viewBox="0 0 220 220" className="size-full -rotate-90" aria-hidden>
                <circle cx="110" cy="110" r={radius} fill="none" stroke="var(--muted)" strokeWidth="10" />
                <circle
                  cx="110"
                  cy="110"
                  r={radius}
                  fill="none"
                  stroke="var(--brand)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - ringFrac)}
                />
              </svg>
              <output className="absolute font-mono text-5xl font-semibold tracking-tight tabular-nums">{formatClock(timerLeft)}</output>
            </div>
            <div className="flex flex-wrap justify-center gap-1.5">
              {[60, 300, 600, 900, 1800].map((sec) => (
                <Button
                  key={sec}
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerTotal(sec);
                    setTimerLeft(sec);
                  }}
                >
                  {sec / 60} min
                </Button>
              ))}
            </div>
            <div className="flex gap-2">
              <MainButton size="lg" disabled={timerLeft <= 0} onClick={() => setTimerRunning((r) => !r)}>
                {timerRunning ? <PauseIcon /> : <PlayIcon />}
                {timerRunning ? t.pause : t.start}
              </MainButton>
              <Button
                variant="outline"
                size="lg"
                onClick={() => {
                  setTimerRunning(false);
                  setTimerLeft(timerTotal);
                }}
              >
                <RotateCcwIcon />
                {t.reset}
              </Button>
            </div>
          </div>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.settingsHeading}>
          <div className="grid gap-3">
            <div className="grid gap-1">
              <Label className="text-xs font-normal text-muted-foreground">{t.focusMinutesLabel}</Label>
              <Input
                type="number"
                min={1}
                max={120}
                value={String(focusMins)}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(120, Number(e.target.value) || 25));
                  setFocusMins(v);
                  if (!pomoRunning && phase === "focus") setPomoLeft(v * 60);
                }}
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-xs font-normal text-muted-foreground">{t.breakMinutesLabel}</Label>
              <Input
                type="number"
                min={1}
                max={60}
                value={String(breakMins)}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(60, Number(e.target.value) || 5));
                  setBreakMins(v);
                  if (!pomoRunning && phase === "break") setPomoLeft(v * 60);
                }}
              />
            </div>
            <div className="flex gap-1.5 pt-1">
              <Button
                variant={phase === "focus" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setPomoRunning(false);
                  setPhase("focus");
                  setPomoLeft(focusMins * 60);
                }}
              >
                {t.focusPhase}
              </Button>
              <Button
                variant={phase === "break" ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setPomoRunning(false);
                  setPhase("break");
                  setPomoLeft(breakMins * 60);
                }}
              >
                {t.breakPhase}
              </Button>
            </div>
          </div>
        </PanelGroup>
      </Panel>
    </Workspace>
  );
}
