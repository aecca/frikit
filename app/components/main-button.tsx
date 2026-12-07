import type { ComponentProps } from "react";
import { Button } from "~/components/ui/button";
import { Tip } from "~/components/ui/tooltip";

export function MainButton(props: ComponentProps<typeof Button>) {
  return (
    <Tip shortcut="mod+enter">
      <Button data-main-action="" {...props} />
    </Tip>
  );
}
