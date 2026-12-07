import { cn } from "cn";
import { ImageIcon, ImageOffIcon, LoaderCircleIcon } from "~/components/icons";

export type Tile = { id: string; name: string; preview?: string; state: "waiting" | "working" | "done" | "failed"; note: string };

function Face({ tile }: { tile: Tile }) {
  if (tile.state === "failed") return <ImageOffIcon aria-hidden className="size-5 text-muted-foreground" />;
  if (tile.preview) return <img src={tile.preview} alt="" className="size-full object-cover" />;
  if (tile.state === "working") return <LoaderCircleIcon aria-hidden className="size-5 animate-spin text-muted-foreground" />;
  return <ImageIcon aria-hidden className="size-5 text-muted-foreground/60" />;
}

export function ProgressStrip({ tiles, selectedId, onSelect }: { tiles: Tile[]; selectedId?: string; onSelect: (id: string) => void }) {
  return (
    <ul className="flex gap-2 overflow-x-auto p-0.5 pb-1 [scrollbar-width:thin] [&>li]:animate-in [&>li]:fill-mode-both [&>li]:duration-300 [&>li]:ease-out [&>li]:fade-in [&>li]:slide-in-from-bottom-1 [&>li]:[animation-delay:calc(min(sibling-index(),16)*30ms)] motion-reduce:[&>li]:animate-none">
      {tiles.map((tile) => (
        <li key={tile.id} className="shrink-0">
          <button
            type="button"
            aria-pressed={tile.id === selectedId}
            aria-label={tile.name}
            title={tile.name}
            onClick={() => onSelect(tile.id)}
            className="group grid w-16 gap-1 rounded-md text-center outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="grid size-16 place-items-center overflow-hidden rounded-md bg-background ring-1 ring-foreground/10 transition-shadow group-aria-pressed:ring-2 group-aria-pressed:ring-foreground">
              <Face tile={tile} />
            </span>
            <span className={cn("truncate text-xs tabular-nums", tile.state === "failed" ? "text-destructive" : "text-muted-foreground")}>{tile.note}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
