import { cn } from "cn";
import { useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { ChevronRightIcon, XIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { buildMeetingSummary, inspectZoneAt, worldCities } from "./logic";

const HOURS = Array.from({ length: 24 }, (_, i) => i);

export default function WorldClockTool({ lang: _lang }: { lang: Lang }) {
  const texts = useMessages().tools["world-clock"];
  const t = texts.ui;
  const [dateIso, setDateIso] = useState("2026-12-06");
  const [utcHour, setUtcHour] = useState(15);
  const [utcMinute, setUtcMinute] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>(["lima", "cdmx", "saopaulo", "madrid", "newyork"]);

  const selectedCities = useMemo(
    () => selectedIds.map((id) => worldCities.find((c) => c.id === id)).filter((c): c is (typeof worldCities)[number] => Boolean(c)),
    [selectedIds],
  );
  const remainingCities = worldCities.filter((c) => !selectedIds.includes(c.id));
  const addItems = remainingCities.map((c) => ({ value: c.id, label: `${c.city} (${c.country})` }));

  const instant = useMemo(
    () => new Date(`${dateIso}T${String(utcHour).padStart(2, "0")}:${String(utcMinute).padStart(2, "0")}:00Z`),
    [dateIso, utcHour, utcMinute],
  );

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
    <div className="grid gap-6">
      {/* Compact Single-Row Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Input
          type="date"
          aria-label={t.dateLabel}
          value={dateIso}
          onChange={(e) => e.target.value && setDateIso(e.target.value)}
          className="w-40"
        />
        <SegmentedControl
          aria-label="Minutos"
          value={String(utcMinute)}
          onValueChange={(v) => setUtcMinute(Number(v))}
          options={[
            { value: "0", label: ":00" },
            { value: "15", label: ":15" },
            { value: "30", label: ":30" },
            { value: "45", label: ":45" },
          ]}
        />
        {remainingCities.length > 0 && (
          <Select
            items={addItems}
            value={null}
            onValueChange={(next) => {
              if (next && !selectedIds.includes(next)) setSelectedIds((prev) => [...prev, next]);
            }}
          >
            <SelectTrigger aria-label={t.addCityHeading} className="w-48">
              <SelectValue placeholder={`+ ${t.addCityHeading}`} />
            </SelectTrigger>
            <SelectContent>
              {addItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="ml-auto">
          <CopyButton value={summary} label={t.copySummary} size="sm" />
        </div>
      </div>

      {/* Unified Calm 24h Matrix Card */}
      <div className="divide-y overflow-hidden rounded-xl border bg-card">
        {selectedCities.map((city) => {
          const current = inspectZoneAt(instant, city.tz, dateIso);
          return (
            <div key={city.id} className="grid gap-2.5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-semibold">{city.city}</span>
                  <span className="text-xs text-muted-foreground">
                    {city.country} · {current.offsetLabel}
                  </span>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-base font-semibold">
                      {current.time24}
                      {current.dayDelta !== 0 && (
                        <span className="ml-1 text-xs font-medium text-brand">{current.dayDelta > 0 ? "+1d" : "-1d"}</span>
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground">{current.time12}</span>
                  </div>
                  {selectedCities.length > 2 && (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t.removeCity}
                      onClick={() => setSelectedIds((prev) => prev.filter((id) => id !== city.id))}
                    >
                      <XIcon className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>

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
                        "h-7 rounded text-[11px] font-mono tabular-nums transition-colors",
                        active
                          ? "bg-foreground font-semibold text-background"
                          : golden
                            ? "bg-success/15 font-medium text-foreground hover:bg-success/25"
                            : slot.isWorkHour
                              ? "bg-muted/75 text-foreground/85 hover:bg-accent"
                              : "bg-muted/25 text-muted-foreground/75 hover:bg-muted/60",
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

      {/* Quiet Legend + Collapsible Invite Text */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>{t.clickHint}</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-success/25" />
            {t.workHoursLegend}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-foreground" />
            {t.selectedLegend}
          </span>
        </div>
      </div>

      <details className="group border-t pt-4">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRightIcon aria-hidden className="size-4 transition-transform duration-150 group-open:rotate-90" />
          <span>{t.summaryTitle}</span>
        </summary>
        <pre className="mt-3 overflow-auto whitespace-pre-wrap rounded-xl border bg-card p-4 font-mono text-xs leading-relaxed">
          {summary}
        </pre>
      </details>
    </div>
  );
}
