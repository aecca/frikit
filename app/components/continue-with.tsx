import { cn } from "cn";
import { Link } from "react-router";
import { useToolPage } from "~/components/tool-host";
import { ToolIcon } from "~/components/tool-icon";
import { buttonVariants } from "~/components/ui/button";
import { handOff } from "~/lib/handoff";
import { ui } from "~/lib/i18n";

export function ContinueWith({ files }: { files: () => File[] }) {
  const { lang, next } = useToolPage();
  if (next.length === 0) return null;
  const label = ui[lang].continueWith;
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-2 text-sm">
      <span className="mr-1 text-muted-foreground">{label}</span>
      {next.map((tool) => (
        <Link
          key={tool.id}
          to={tool.href}
          onClick={() => handOff(files())}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5 font-normal")}
        >
          <ToolIcon node={tool.icon} className="text-muted-foreground" />
          {tool.name}
        </Link>
      ))}
    </nav>
  );
}
