import { Tooltip, TooltipContent, TooltipShortcut, TooltipTrigger } from "@ui-sdk/react/tooltip"
import { cn } from "cn"
import type { ReactElement } from "react"

function Tip({
  label,
  shortcut,
  side,
  describes = false,
  children,
}: {
  label?: string
  shortcut?: string
  side?: "top" | "right" | "bottom" | "left"
  describes?: boolean
  children: ReactElement<{ disabled?: boolean }>
}) {
  if (children.props.disabled) return children
  return (
    <Tooltip shortcut={shortcut} delay={500} type={label && !describes ? "label" : "description"}>
      <TooltipTrigger render={children} />
      <TooltipContent
        side={side}
        sideOffset={6}
        className="flex items-center gap-2 rounded-lg bg-foreground px-2.5 py-1.5 text-[12px] leading-4 font-medium text-background shadow-[0_4px_14px_-4px_oklch(0_0_0/30%)] [transform-origin:var(--transform-origin)] transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-instant:transition-none data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-opacity"
      >
        {label}
        {shortcut && <TooltipShortcut className={cn("font-sans tracking-wide", label && "font-normal text-background/60")} />}
      </TooltipContent>
    </Tooltip>
  )
}

export { Tip }
