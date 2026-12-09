import { Menu, MenuContent, MenuGroup, MenuGroupLabel, MenuItem, MenuSeparator, MenuTrigger } from "@ui-sdk/react/menu";
import { cn } from "cn";
import { useState } from "react";
import { useNavigate } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import { ArrowRightIcon, ChevronDownIcon } from "~/components/icons";
import { useToolPage } from "~/components/tool-host";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { useLang, useMessages } from "~/i18n/context";
import { handOff } from "~/lib/handoff";
import { advancePlan, planStep, startPlan } from "~/lib/plan";
import { recipesFrom } from "~/lib/recipes";
import { toolById, toolHref } from "~/lib/registry";
import type { ToolInfo } from "~/lib/types";

const item = "flex cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 text-[14.5px] outline-hidden select-none data-highlighted:bg-accent";

export function ContinueWith({ files, className }: { files: () => File[] | Promise<File[]>; className?: string }) {
  const lang = useLang();
  const messages = useMessages();
  const navigate = useNavigate();
  const { id, next } = useToolPage();
  const [preparing, setPreparing] = useState(false);
  const planned = planStep(id)?.next;
  const recipes = planned || !id ? [] : recipesFrom(id);

  async function go(tool: ToolInfo, start?: () => void) {
    setPreparing(true);
    const ready = await Promise.resolve()
      .then(files)
      .catch(() => null);
    setPreparing(false);
    if (!ready) return;
    start?.();
    handOff(ready);
    navigate(toolHref(tool, lang), { viewTransition: true });
  }

  return (
    <>
      {planned && (
        <Button className={cn("w-fit gap-1.5", className)} disabled={preparing} onClick={() => void go(toolById(planned), advancePlan)}>
          {messages.app.nextStep(messages.tools[planned].name)}
          <ArrowRightIcon aria-hidden />
        </Button>
      )}
      {(next.length > 0 || recipes.length > 0) && (
        <Menu>
          <MenuTrigger disabled={preparing} className={cn(buttonVariants({ variant: "outline" }), "w-fit gap-1.5", className)}>
            {messages.app.continueWith}
            <ChevronDownIcon aria-hidden className="text-muted-foreground" />
          </MenuTrigger>
          <MenuContent
            align="start"
            sideOffset={6}
            className="z-50 max-h-(--available-height) min-w-56 origin-(--transform-origin) overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 animation-duration-100 data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0"
          >
            {next.map((tool) => (
              <MenuItem key={tool.id} onSelect={() => void go(tool)} className={item}>
                <ToolIcon tool={tool} className="size-4 text-(--tone)" />
                {messages.tools[tool.id].name}
              </MenuItem>
            ))}
            {recipes.length > 0 && (
              <>
                {next.length > 0 && <MenuSeparator className="-mx-1 my-1 h-px bg-foreground/10" />}
                <MenuGroup>
                  <MenuGroupLabel className="px-2 pt-1.5 pb-1 text-[12px] text-muted-foreground">{messages.recipes.title}</MenuGroupLabel>
                  {recipes.map((recipe) => (
                    <MenuItem key={recipe.id} onSelect={() => void go(toolById(recipe.steps[1]), () => startPlan(recipe, 1))} className={item}>
                      <ToolIcon glyph="flow-arrow" className="size-4 text-muted-foreground" />
                      {messages.recipes.names[recipe.id]}
                    </MenuItem>
                  ))}
                </MenuGroup>
              </>
            )}
          </MenuContent>
        </Menu>
      )}
    </>
  );
}
