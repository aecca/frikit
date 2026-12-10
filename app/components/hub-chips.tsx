import { cn } from "cn";
import { Link } from "react-router";
import { CountryFlag } from "~/components/flag";
import type { Country } from "~/lib/country";

export type Chip = { key: string; name: string; to: string; active?: boolean; flag?: Country };

export const chip = "inline-flex h-8 items-center gap-2 rounded-md border bg-background px-3 text-sm transition-colors hover:border-input hover:bg-foreground/[0.03]";

export function HubChips({ label, links }: { label: string; links: Chip[] }) {
  return (
    <div>
      <h2 className="mb-3 text-sm font-medium text-muted-foreground">{label}</h2>
      <ul className="flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.key}>
            <Link
              viewTransition
              to={link.to}
              prefetch="intent"
              aria-current={link.active ? "page" : undefined}
              className={cn(chip, "font-medium", link.active && "border-foreground/30 bg-foreground/[0.05]")}
            >
              {link.flag && <CountryFlag country={link.flag} />}
              {link.name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
