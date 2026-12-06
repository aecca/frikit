import * as React from "react"
import {
  SegmentedControlIndicator,
  SegmentedControlItem,
  SegmentedControl as SegmentedControlRoot,
} from "@ui-sdk/react/segmented-control"
import { cn } from "cn"

type SegmentedOption<T extends string> = { value: T; label: React.ReactNode }

function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  className,
  ...props
}: {
  value: T
  onValueChange: (value: T) => void
  options: readonly SegmentedOption<T>[]
  className?: string
  id?: string
  "aria-label"?: string
  "aria-labelledby"?: string
}) {
  return (
    <SegmentedControlRoot
      value={value}
      onValueChange={(next) => {
        const option = options.find((candidate) => candidate.value === next)
        if (option) onValueChange(option.value)
      }}
      className={cn(
        "relative isolate inline-flex w-fit max-w-full gap-0.5 rounded-lg bg-muted p-[3px]",
        className
      )}
      {...props}
    >
      <SegmentedControlIndicator className="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-md bg-card shadow-xs ring-1 ring-foreground/10 transition-[left,width] duration-200 ease-out not-data-visible:hidden motion-reduce:transition-none dark:bg-white/12" />
      {options.map((option) => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          className="relative z-10 inline-flex h-8 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none select-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20 data-checked:text-foreground data-disabled:cursor-not-allowed data-disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0"
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControlRoot>
  )
}

export { SegmentedControl, type SegmentedOption }
