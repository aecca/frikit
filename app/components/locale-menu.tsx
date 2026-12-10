import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import { cn } from "cn";
import { useMemo } from "react";
import { Link } from "react-router";
import { CountryFlag } from "~/components/flag";
import { CheckIcon, ChevronsUpDownIcon, GlobeIcon } from "~/components/icons";
import { useLang, useMessages } from "~/i18n/context";
import { chooseView, countries, useVisitorView, type View } from "~/lib/country";
import { langNames, langs, type Localized } from "~/lib/paths";

const item =
  "flex cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 text-[14px] outline-hidden select-none data-highlighted:bg-accent";
const heading = "px-2 pt-1.5 pb-1 text-[12px] text-muted-foreground";
const check = <CheckIcon aria-hidden className="size-4 text-muted-foreground" />;

function Globe() {
  return (
    <span aria-hidden className="flex w-5 shrink-0 justify-center">
      <GlobeIcon className="size-4 text-muted-foreground" />
    </span>
  );
}

export function LocaleMenu({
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
  const view = useVisitorView();
  const regions = useMemo(() => new Intl.DisplayNames([lang], { type: "region" }), [lang]);
  const place = view === "any" ? t.allCountries : view === "other" ? t.otherCountry : regions.of(view);
  return (
    <Menu>
      <MenuTrigger
        aria-label={`${t.place}: ${langNames[lang]}, ${place}`}
        className={cn(
          "flex h-8 items-center gap-2 rounded-md pr-1.5 pl-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground aria-expanded:bg-foreground/5 aria-expanded:text-foreground",
          className,
        )}
      >
        <span data-in="any other" className="contents">
          <Globe />
        </span>
        {countries.map((country) => (
          <span key={country} data-in={country} className="contents">
            <CountryFlag country={country} />
          </span>
        ))}
        <span className="uppercase">{lang}</span>
        <ChevronsUpDownIcon aria-hidden className="size-3.5 opacity-80" />
      </MenuTrigger>
      <MenuContent
        side="top"
        align="start"
        sideOffset={6}
        className="z-50 max-h-(--available-height) min-w-52 origin-(--transform-origin) overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 animation-duration-100 data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0"
      >
        <MenuGroup>
          <MenuGroupLabel className={heading}>{t.language}</MenuGroupLabel>
          {langs.map((other) => (
            <MenuItem
              key={other}
              render={<Link to={alternates[other]} hrefLang={other} lang={other} onClick={onNavigate} />}
              aria-current={other === lang ? "true" : undefined}
              className={item}
            >
              {langNames[other]}
              {other === lang && <span className="ml-auto">{check}</span>}
            </MenuItem>
          ))}
        </MenuGroup>
        <MenuSeparator className="-mx-1 my-1 h-px bg-foreground/10" />
        <MenuRadioGroup<View> value={view} onValueChange={chooseView}>
          <MenuGroupLabel className={heading}>{t.country}</MenuGroupLabel>
          {countries.map((country) => (
            <MenuRadioItem key={country} value={country} closeOnSelect className={item}>
              <CountryFlag country={country} />
              {regions.of(country)}
              <MenuItemIndicator className="ml-auto">{check}</MenuItemIndicator>
            </MenuRadioItem>
          ))}
          <MenuRadioItem value="other" closeOnSelect className={item}>
            <Globe />
            {t.otherCountry}
            <MenuItemIndicator className="ml-auto">{check}</MenuItemIndicator>
          </MenuRadioItem>
          <MenuRadioItem value="any" closeOnSelect className={item}>
            <Globe />
            {t.allCountries}
            <MenuItemIndicator className="ml-auto">{check}</MenuItemIndicator>
          </MenuRadioItem>
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
