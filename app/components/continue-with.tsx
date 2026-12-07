import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { cn } from "cn";
import { useNavigate } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import { ArrowRightIcon, ChevronDownIcon } from "~/components/icons";
import { useToolPage } from "~/components/tool-host";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { useLang, useMessages } from "~/i18n/context";
import { handOff } from "~/lib/handoff";
import { advancePlan, planStep } from "~/lib/plan";
import { toolById, toolHref } from "~/lib/registry";
import type { ToolInfo } from "~/lib/types";

export function ContinueWith({ files, className }: { files: () => File[]; className?: string }) {
  const lang = useLang();
  const messages = useMessages();
  const navigate = useNavigate();
  const { id, next } = useToolPage();
  const planned = planStep(id)?.next;

  function go(tool: ToolInfo) {
    handOff(files());
    navigate(toolHref(tool, lang), { viewTransition: true });
  }

  return (
    <>
      {planned && (
        <Button
          className={cn("w-fit gap-1.5", className)}
          onClick={() => {
            advancePlan();
            go(toolById(planned));
          }}
        >
          {messages.app.nextStep(messages.tools[planned].name)}
          <ArrowRightIcon aria-hidden />
        </Button>
      )}
      {next.length > 0 && (
        <Menu>
          <MenuTrigger className={cn(buttonVariants({ variant: "outline" }), "w-fit gap-1.5", className)}>
            {messages.app.continueWith}
            <ChevronDownIcon aria-hidden className="text-muted-foreground" />
          </MenuTrigger>
          <MenuContent
            align="start"
            sideOffset={6}
            className="z-50 max-h-(--available-height) min-w-56 origin-(--transform-origin) overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 animation-duration-100 data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0"
          >
            {next.map((tool) => (
              <MenuItem
                key={tool.id}
                onSelect={() => go(tool)}
                className="flex cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 text-[14.5px] outline-hidden select-none data-highlighted:bg-accent"
              >
                <ToolIcon tool={tool} className="size-4 text-(--tone)" />
                {messages.tools[tool.id].name}
              </MenuItem>
            ))}
          </MenuContent>
        </Menu>
      )}
    </>
  );
}
