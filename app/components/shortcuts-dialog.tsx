import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { Fragment } from "react";
import { XIcon } from "~/components/icons";
import { useLang, useMessages } from "~/i18n/context";
import { type ShortcutTexts, shortcutTexts, toolShortcuts } from "~/i18n/shortcuts";
import { useMac } from "~/lib/keyboard";
import type { ToolId } from "~/lib/types";

type Row = { keys: string; label: string; detail?: string };

const macOrder = ["alt", "shift", "mod"];

function label(token: string, mac: boolean, t: ShortcutTexts) {
  switch (token) {
    case "mod":
      return mac ? "⌘" : "Ctrl";
    case "shift":
      return mac ? "⇧" : "Shift";
    case "alt":
      return mac ? "⌥" : "Alt";
    case "enter":
      return mac ? "↩" : "Enter";
    case "escape":
      return "Esc";
    case "delete":
      return mac ? "⌫" : t.delete;
    case "backspace":
      return "⌫";
    case "space":
      return t.space;
    case "arrowleft":
      return "←";
    case "arrowright":
      return "→";
    case "arrows":
      return "← ↑ ↓ →";
    case "plus":
      return "+";
    case "minus":
      return "−";
    default:
      return token.toUpperCase();
  }
}

function tokens(combo: string, mac: boolean) {
  const parts = combo.split("+");
  if (!mac) return parts;
  const rank = (part: string) => (macOrder.includes(part) ? macOrder.indexOf(part) : macOrder.length);
  return [...parts].sort((a, b) => rank(a) - rank(b));
}

function Keys({ keys, mac, t }: { keys: string; mac: boolean; t: ShortcutTexts }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      {keys.split(" ").map((combo, index) => (
        <Fragment key={combo}>
          {index > 0 && <span className="text-[12px] text-muted-foreground">{t.or}</span>}
          <span className="flex items-center gap-1">
            {tokens(combo, mac).map((token) => (
              <kbd
                key={token}
                className="grid h-6 min-w-6 place-items-center rounded-md border border-foreground/[0.1] bg-muted/60 px-1.5 font-sans text-[12px] leading-none text-foreground/80"
              >
                {label(token, mac, t)}
              </kbd>
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

function Group({ title, rows, mac, t }: { title: string; rows: Row[]; mac: boolean; t: ShortcutTexts }) {
  return (
    <section className="grid gap-1">
      <h3 className="pb-1 text-[12px] text-muted-foreground">{title}</h3>
      <dl className="grid">
        {rows.map((row) => (
          <div key={row.keys} className="flex items-center justify-between gap-4 py-1.5 text-[13.5px]">
            <dt className="min-w-0 truncate">
              {row.label}
              {row.detail && <span className="text-muted-foreground"> · {row.detail}</span>}
            </dt>
            <dd>
              <Keys keys={row.keys} mac={mac} t={t} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default function ShortcutsDialog({
  open,
  onOpenChange,
  tool,
  main,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tool?: ToolId;
  main: string | null;
}) {
  const t = shortcutTexts[useLang()];
  const tools = useMessages().tools;
  const mac = useMac();
  const own: Row[] = [
    ...(main ? [{ keys: "mod+enter", label: t.run, detail: main }] : []),
    ...(tool ? (toolShortcuts[tool] ?? []) : []).map(([keys, action]) => ({ keys, label: t.actions[action] })),
  ];
  const slashTaken = own.some((row) => row.keys.split(" ").includes("/"));
  const general: Row[] = [
    { keys: "mod+k", label: t.search },
    ...(slashTaken ? [] : [{ keys: "/", label: t.focusSearch }]),
    { keys: "?", label: t.help },
    { keys: "escape", label: t.escape },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/20 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 dark:bg-black/50" />
      <DialogContent className="fixed top-[min(14vh,8rem)] left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[min(27rem,calc(100%-1.5rem))] -translate-x-1/2 gap-5 overflow-y-auto rounded-xl border bg-popover p-5 text-popover-foreground shadow-lg transition-[opacity,translate] duration-150 ease-out outline-none data-ending-style:opacity-0 data-starting-style:translate-y-1.5 data-starting-style:opacity-0">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle className="text-[15px] font-medium">{t.title}</DialogTitle>
          <DialogClose
            aria-label={t.close}
            className="-mr-1.5 grid size-8 place-items-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20"
          >
            <XIcon className="size-4" />
          </DialogClose>
        </div>
        <Group title={t.general} rows={general} mac={mac} t={t} />
        {tool && own.length > 0 && <Group title={tools[tool].name} rows={own} mac={mac} t={t} />}
      </DialogContent>
    </Dialog>
  );
}
