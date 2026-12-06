import * as React from "react"
import { Button as ButtonPrimitive } from "@ui-sdk/react/button"
import type { VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { buttonVariants } from "~/components/ui/button-variants"
import { useMessages } from "~/i18n/context"

function Button({
  className,
  variant = "default",
  size = "default",
  pendingAnnouncement,
  ...props
}: React.ComponentProps<typeof ButtonPrimitive> &
  VariantProps<typeof buttonVariants>) {
  const { working } = useMessages().app
  return (
    <ButtonPrimitive
      className={cn(buttonVariants({ variant, size, className }))}
      pendingAnnouncement={pendingAnnouncement ?? working}
      {...props}
    />
  )
}

export { Button }
