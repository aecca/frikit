import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";

export function SpotPicker<T extends string>({
  spots,
  value,
  labels,
  labelledBy,
  disabled,
  onChange,
}: {
  spots: readonly T[];
  value: T;
  labels: Record<T, string>;
  labelledBy: string;
  disabled?: boolean;
  onChange: (spot: T) => void;
}) {
  return (
    <ToggleGroup
      aria-labelledby={labelledBy}
      value={[value]}
      onValueChange={(next) => {
        const spot = spots.find((each) => each === next[0]);
        if (spot) onChange(spot);
      }}
      deselectable={false}
      disabled={disabled}
      variant="outline"
      spacing={1}
      className="grid shrink-0 grid-cols-3"
    >
      {spots.map((spot) => (
        <ToggleGroupItem key={spot} value={spot} aria-label={labels[spot]} className="size-8 min-w-0 p-0">
          <span className="size-2.5 rounded-[3px] bg-foreground/15 group-aria-pressed/toggle:bg-foreground" />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
