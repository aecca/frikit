"use client"

import * as React from "react"
import { Toggle as TogglePrimitive } from "@ui-sdk/react/toggle"
import type { VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { toggleVariants } from "~/components/ui/toggle-variants"

function Toggle({
  className,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<typeof TogglePrimitive> &
  VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Toggle }
