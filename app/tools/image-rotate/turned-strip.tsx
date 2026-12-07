import { cn } from "cn";
import { ImageIcon, ImageOffIcon } from "~/components/icons";

export type TurnedThumb = { id: string; name: string; preview?: string; transform?: string; failed?: boolean; note?: string };

function Face({ item }: { item: TurnedThumb }) {
  if (item.failed) return <ImageOffIcon aria-hidden className="size-5 text-muted-foreground" />;
  if (!item.preview) return <ImageIcon aria-hidden className="size-5 text-muted-foreground/60" />;
  return <img src={item.preview} alt="" className="size-full object-cover" style={item.transform ? { transform: item.transform } : undefined} />;
}

export function TurnedStrip({ items, selectedId, onSelect }: { items: TurnedThumb[]; selectedId?: string; onSelect: (id: string) => void }) {
  return (
    <ul className="flex gap-2 overflow-x-auto p-0.5 pb-1 [scrollbar-width:thin] [&>li]:animate-in [&>li]:fill-mode-both [&>li]:duration-300 [&>li]:ease-out [&>li]:fade-in [&>li]:slide-in-from-bottom-1 [&>li]:[animation-delay:calc(min(sibling-index(),16)*30ms)] motion-reduce:[&>li]:animate-none">
      {items.map((item) => (
        <li key={item.id} className="shrink-0">
          <button
            type="button"
            aria-pressed={item.id === selectedId}
            aria-label={item.name}
            title={item.name}
            onClick={() => onSelect(item.id)}
            className="group grid w-16 gap-1 rounded-md text-center outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="grid size-16 place-items-center overflow-hidden rounded-md bg-background ring-1 ring-foreground/10 transition-shadow group-aria-pressed:ring-2 group-aria-pressed:ring-foreground">
              <Face item={item} />
            </span>
            {item.note !== undefined && (
              <span className={cn("truncate text-xs tabular-nums", item.failed ? "text-destructive" : "text-muted-foreground")}>{item.note}</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
