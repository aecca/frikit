import { cn } from "cn";
import { ArrowUpRightIcon, ThumbsDownIcon, ThumbsUpIcon } from "~/components/icons";
import { useLang, useMessages } from "~/i18n/context";
import { recordToolFeedback } from "~/lib/analytics";
import { saveVote, useVote, type Vote } from "~/lib/feedback";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { repoUrl } from "~/lib/project";
import type { ToolId } from "~/lib/types";
import { shownToolUses, useUsageSummary } from "~/lib/usage";

const choice =
  "inline-flex h-8 items-center gap-1.5 rounded-full border border-foreground/[0.1] px-3 text-[13px] text-foreground/75 transition-colors outline-none hover:border-foreground/25 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20";

export function ToolFeedback({ tool }: { tool: ToolId }) {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.app.feedback;
  const app = messages.app;
  const vote = useVote(tool);
  const locale = useNumberLocale(lang);
  const summary = useUsageSummary();
  const uses = summary?.tools[tool] ?? 0;
  const issue = `${repoUrl}/issues/new?title=${encodeURIComponent(`${messages.tools[tool].name}: `)}`;

  function answer(value: Vote) {
    saveVote(tool, value);
    recordToolFeedback(tool, lang, value);
  }

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t px-(--gutter) py-3 text-[13.5px] text-muted-foreground">
      <div aria-live="polite" className="flex min-h-8 items-center gap-2">
        {vote ? (
          <p>{t.thanks}</p>
        ) : (
          <>
            <p className="mr-1">{t.question}</p>
            <button type="button" onClick={() => answer("yes")} className={choice}>
              <ThumbsUpIcon className="size-3.5" />
              {t.yes}
            </button>
            <button type="button" onClick={() => answer("no")} className={choice}>
              <ThumbsDownIcon className="size-3.5" />
              {t.no}
            </button>
          </>
        )}
      </div>
      {summary && uses >= shownToolUses && <p className="tabular-nums">{app.usage(formatNumber(uses, locale, 0), summary.days)}</p>}
      <a
        href={issue}
        target="_blank"
        rel="noreferrer"
        className={cn("group ml-auto inline-flex items-center gap-1 transition-colors hover:text-foreground", vote === "no" && "text-foreground")}
      >
        {vote === "no" ? t.missing : t.request}
        <ArrowUpRightIcon aria-hidden className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none" />
        <span className="sr-only"> {messages.app.newTab}</span>
      </a>
    </div>
  );
}
