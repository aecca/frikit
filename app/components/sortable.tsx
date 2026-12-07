import { ArrowLeftIcon, ArrowRightIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";

export function MoveButtons({
  name,
  index,
  count,
  labels,
  onMove,
}: {
  name: string;
  index: number;
  count: number;
  labels: { earlier: string; later: string };
  onMove: (by: number) => void;
}) {
  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        className="text-muted-foreground"
        data-move="-1"
        aria-label={`${labels.earlier}: ${name}`}
        disabled={index === 0}
        onClick={() => onMove(-1)}
      >
        <ArrowLeftIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        className="text-muted-foreground"
        data-move="1"
        aria-label={`${labels.later}: ${name}`}
        disabled={index === count - 1}
        onClick={() => onMove(1)}
      >
        <ArrowRightIcon />
      </Button>
    </>
  );
}
