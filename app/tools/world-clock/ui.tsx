import { cn } from "cn";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Canvas, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { buildMeetingSummary, inspectZoneAt, worldCities } from "./logic";

const HOURS = Array.from({ length: 24 }, (_, i) => i);

export default function WorldClockTool({ lang: _lang }: { lang: Lang }) {
  const texts = useMessages().tools["world-clock"];
  const t = texts.ui;
  const [dateIso, setDateIso] = useState("2026-12-06");
  const [utcHour, setUtcHour] = useState(15); // 10:00 Lima, 09:00 CDMX, 12:00 SP, 16:00 Madrid
  const [utcMinute, setUtcMinute] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>(["lima", "cdmx", "saopaulo", "madrid", "newyork"]);

  const selectedCities = useMemo(
    () => selectedIds.map((id) => worldCities.find((c) => c.id === id)).filter((c): c is (typeof worldCities)[number] => Boolean(c)),
    [selectedIds],
  );
  const remainingCities = worldCities.filter((c) => !selectedIds.includes(c.id));

  const instant = useMemo(
    () => new Date(`${dateIso}T${String(utcHour).padStart(2, "0")}:${String(utcMinute).padStart(2, "0")}:00Z`),
    [dateIso, utcHour, utcMinute],
  );

  // Determine which UTC hours are working hours (9..18) for ALL selected cities!
  const goldenHours = useMemo(() => {
    return new Set(
      HOURS.filter((h) => {
        const probe = new Date(`${dateIso}T${String(h).padStart(2, "0")}:00:00Z`);
        return selectedCities.length > 0 && selectedCities.every((c) => inspectZoneAt(probe, c.tz, dateIso).isWorkHour);
      }),
    );
  }, [selectedCities, dateIso]);

  const summary = useMemo(() => buildMeetingSummary(selectedCities, dateIso, utcHour, utcMinute), [selectedCities, dateIso, utcHour, utcMinute]);

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{t.clickHint}</span>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-emerald-500/25 ring-1 ring-emerald-500/50" />
              {t.workHoursLegend}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-brand" />
              {t.selectedLegend}
            </span>
          </div>
        </div>

        {/* Interactive 24h Matrix */}
        <div className="grid gap-3">
          {selectedCities.map((city) => {
            const current = inspectZoneAt(instant, city.tz, dateIso);
            return (
              <div key={city.id} className="grid gap-2 rounded-xl border bg-card p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{city.flag}</span>
                    <div>
                      <p className="text-sm font-semibold leading-tight">{city.city}</p>
                      <p className="text-[11px] text-muted-foreground">{current.offsetLabel}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right tabular-nums">
                      <p className="font-mono text-lg font-semibold leading-tight">
                        {current.time24}
                        {current.dayDelta !== 0 && (
                          <span className="ml-1 text-xs text-brand">{current.dayDelta > 0 ? "+1d" : "-1d"}</span>
                        )}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{current.time12}</p>
                    </div>
                    {selectedCities.length > 2 && (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={t.removeCity}
                        onClick={() => setSelectedIds((prev) => prev.filter((id) => id !== city.id))}
                      >
                        <Trash2Icon className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* 24-hour interactive strip */}
                <div className="grid grid-cols-12 gap-0.5 sm:grid-cols-24">
                  {HOURS.map((h) => {
                    const probe = new Date(`${dateIso}T${String(h).padStart(2, "0")}:00:00Z`);
                    const slot = inspectZoneAt(probe, city.tz, dateIso);
                    const active = h === utcHour;
                    const golden = goldenHours.has(h);
                    return (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setUtcHour(h)}
                        title={`${city.city} ${slot.time24}`}
                        className={cn(
                          "h-7 rounded text-[10px] font-mono tabular-nums transition-colors",
                          active
                            ? "bg-brand font-bold text-white shadow-xs"
                            : golden
                              ? "bg-emerald-500/20 font-medium text-emerald-900 hover:bg-emerald-500/35 dark:text-emerald-200"
                              : slot.isWorkHour
                                ? "bg-muted/80 text-foreground hover:bg-accent"
                                : "bg-muted/25 text-muted-foreground hover:bg-muted/60",
                        )}
                      >
                        {slot.hour}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Copyable meeting invite text */}
        <section className="grid gap-2 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold">{t.summaryTitle}</h2>
            <CopyButton value={summary} size="sm" />
          </div>
          <pre className="overflow-auto whitespace-pre-wrap rounded-lg bg-background p-3 font-mono text-xs leading-relaxed">{summary}</pre>
        </section>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.dateHeading}>
          <div className="grid gap-2.5">
            <div className="grid gap-1">
              <Label className="text-xs font-normal text-muted-foreground">{t.dateLabel}</Label>
              <Input type="date" value={dateIso} onChange={(e) => e.target.value && setDateIso(e.target.value)} />
            </div>
            <div className="grid gap-1">
              <Label className="text-xs font-normal text-muted-foreground">
                UTC: {String(utcHour).padStart(2, "0")}:{String(utcMinute).padStart(2, "0")}
              </Label>
              <input
                type="range"
                min={0}
                max={23}
                value={utcHour}
                onChange={(e) => setUtcHour(Number(e.target.value))}
                className="w-full accent-brand"
              />
            </div>
            <div className="flex gap-1.5">
              {[0, 15, 30, 45].map((m) => (
                <Button key={m} variant={utcMinute === m ? "default" : "outline"} size="sm" onClick={() => setUtcMinute(m)}>
                  :{String(m).padStart(2, "0")}
                </Button>
              ))}
            </div>
          </div>
        </PanelGroup>

        {remainingCities.length > 0 && (
          <PanelGroup label={t.addCityHeading}>
            <div className="flex flex-wrap gap-1.5">
              {remainingCities.map((c) => (
                <Button
                  key={c.id}
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedIds((prev) => [...prev, c.id])}
                >
                  <PlusIcon className="size-3.5" />
                  {c.flag} {c.city}
                </Button>
              ))}
            </div>
          </PanelGroup>
        )}

        <PanelResult>
          <CopyButton value={summary} label={t.copySummary} />
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
