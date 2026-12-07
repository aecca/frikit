import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { cn } from "cn";
import { Link } from "react-router";
import { Flag } from "~/components/flag";
import { CheckIcon, ChevronsUpDownIcon } from "~/components/icons";
import { useLang, useMessages } from "~/i18n/context";
import { langNames, langs, type Localized } from "~/lib/paths";

export function LanguageMenu({
  alternates,
  onNavigate,
  className,
}: {
  alternates: Localized<string>;
  onNavigate?: () => void;
  className?: string;
}) {
  const lang = useLang();
  const t = useMessages().app;
  return (
    <Menu>
      <MenuTrigger
        aria-label={`${t.language}: ${langNames[lang]}`}
        className={cn(
          "flex h-8 items-center gap-2 rounded-md pr-1.5 pl-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground aria-expanded:bg-foreground/5 aria-expanded:text-foreground",
          className,
        )}
      >
        <Flag lang={lang} />
        <span className="uppercase">{lang}</span>
        <ChevronsUpDownIcon aria-hidden className="size-3.5 opacity-60" />
      </MenuTrigger>
      <MenuContent
        side="top"
        align="start"
        sideOffset={6}
        className="z-50 min-w-44 origin-(--transform-origin) rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 animation-duration-100 data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0"
      >
        {langs.map((other) => (
          <MenuItem
            key={other}
            render={<Link to={alternates[other]} hrefLang={other} lang={other} onClick={onNavigate} />}
            aria-current={other === lang ? "true" : undefined}
            className="flex cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 text-[14px] outline-hidden select-none data-highlighted:bg-accent"
          >
            <Flag lang={other} />
            {langNames[other]}
            {other === lang && <CheckIcon aria-hidden className="ml-auto size-4 text-muted-foreground" />}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
