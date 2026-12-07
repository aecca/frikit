import type { Ref } from "react";
import { PauseIcon, PlayIcon, SquareIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";

type Labels = { stop: string; pause: string; resume: string };

export function RecordingControls({
  ref,
  paused,
  labels,
  onStop,
  onToggle,
}: {
  ref: Ref<HTMLDivElement>;
  paused: boolean;
  labels: Labels;
  onStop: () => void;
  onToggle: () => void;
}) {
  return (
    <div ref={ref} className="flex flex-wrap gap-3">
      <Button size="lg" onClick={onStop}>
        <SquareIcon />
        {labels.stop}
      </Button>
      <Button size="lg" variant="outline" onClick={onToggle}>
        {paused ? <PlayIcon /> : <PauseIcon />}
        {paused ? labels.resume : labels.pause}
      </Button>
    </div>
  );
}
