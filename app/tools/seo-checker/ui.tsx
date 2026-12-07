import { useDeferredValue, useId, useMemo, useState } from "react";
import { OpenFile } from "~/components/open-file";
import { SeverityMark } from "~/components/severity-mark";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { describeJsonError } from "~/lib/json-problems";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { auditPage, type Finding, type FindingFormat, looksLikeAddress, looksLikeHtml, type Severity, topicOf } from "./logic";
import { parsePage } from "./page";

type FileProblem = "unreadable" | "notText";

const severities: Severity[] = ["error", "warning", "ok", "info"];
const accept = ".html,.htm,.xhtml,.txt,text/html,text/plain";

function useFormat(lang: Lang): FindingFormat {
  const locale = useNumberLocale(lang);
  const { jsonProblems } = useMessages();
  return useMemo(() => {
    const list = new Intl.ListFormat(lang, { type: "conjunction" });
    const either = new Intl.ListFormat(lang, { type: "disjunction" });
    return {
      number: (value) => formatNumber(value, locale),
      list: (items) => list.format(items),
      either: (items) => either.format(items),
      json: (error) => describeJsonError(jsonProblems, error),
    };
  }, [lang, locale, jsonProblems]);
}

function Counts({ findings, format }: { findings: Finding[]; format: FindingFormat }) {
  const t = useMessages().tools["seo-checker"].ui;
  const counts = severities.map((severity) => ({ severity, count: findings.filter((finding) => finding.severity === severity).length }));
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium">
      {counts
        .filter((item) => item.count > 0)
        .map(({ severity, count }) => (
          <li key={severity} className="flex items-center gap-2">
            <span aria-hidden="true">
              <SeverityMark severity={severity} label="" />
            </span>
            {t.counts[severity](count, format.number(count))}
          </li>
        ))}
    </ul>
  );
}

function FindingItem({ finding, format }: { finding: Finding; format: FindingFormat }) {
  const t = useMessages().tools["seo-checker"].ui;
  return (
    <li className="flex items-start gap-3 py-3.5">
      <SeverityMark severity={finding.severity} label={t.severities[finding.severity]} />
      <div className="grid min-w-0 gap-1">
        <p className="text-sm font-medium">{t.topics[topicOf[finding.id]]}</p>
        <p className="text-sm text-pretty wrap-anywhere text-muted-foreground">{t.findings[finding.id](finding, format)}</p>
        {finding.examples && (
          <ul translate="no" className="grid gap-0.5 font-mono text-[13px] wrap-anywhere text-muted-foreground">
            {finding.examples.map((example, index) => (
              <li key={`${index}-${example}`}>{example}</li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

function Report({ findings, format }: { findings: Finding[]; format: FindingFormat }) {
  return (
    <div className="grid gap-4">
      <Counts findings={findings} format={format} />
      <ul className="divide-y rounded-xl border bg-card px-4">
        {findings.map((finding, index) => (
          <FindingItem key={`${index}-${finding.id}`} finding={finding} format={format} />
        ))}
      </ul>
    </div>
  );
}

function hintOf(html: string, fileProblem: FileProblem | null) {
  if (fileProblem) return { problem: true, key: fileProblem } as const;
  if (looksLikeAddress(html)) return { problem: true, key: "pastedUrl" } as const;
  if (html.trim() && !looksLikeHtml(html)) return { problem: true, key: "notHtml" } as const;
  return { problem: false, key: "htmlHint" } as const;
}

export default function SeoChecker({ lang }: { lang: Lang }) {
  const t = useMessages().tools["seo-checker"].ui;
  const id = useId();
  const format = useFormat(lang);
  const [html, setHtml] = useState("");
  const [address, setAddress] = useState("");
  const [fileProblem, setFileProblem] = useState<FileProblem | null>(null);
  const source = useDeferredValue(html);
  const findings = useMemo(() => (looksLikeHtml(source) ? auditPage(parsePage(source), address) : null), [source, address]);
  const hint = hintOf(html, fileProblem);

  function change(next: string) {
    setHtml(next);
    setFileProblem(null);
  }

  async function open(file: File) {
    const text = await file.text().catch(() => null);
    if (text === null) setFileProblem("unreadable");
    else change(text);
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <div className="flex items-end justify-between gap-4">
          <Label htmlFor={`${id}-html`}>{t.html}</Label>
          <OpenFile accept={accept} onFile={open} onReject={() => setFileProblem("notText")} />
        </div>
        <Textarea
          id={`${id}-html`}
          value={html}
          onChange={(event) => change(event.target.value)}
          placeholder={t.htmlPlaceholder}
          aria-describedby={`${id}-hint`}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          className="max-h-96 min-h-40 font-mono text-[13px] leading-relaxed md:text-[13px]"
        />
        <p id={`${id}-hint`} aria-live="polite" className={hint.problem ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
          {t[hint.key]}
        </p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-address`}>
          {t.address} <span className="font-normal text-muted-foreground">({t.optional})</span>
        </Label>
        <Input
          id={`${id}-address`}
          type="url"
          inputMode="url"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder={t.addressPlaceholder}
          aria-describedby={`${id}-address-hint`}
          autoComplete="off"
          spellCheck={false}
        />
        <p id={`${id}-address-hint`} className="text-sm text-muted-foreground">
          {t.addressHint}
        </p>
      </div>
      {findings && <Report findings={findings} format={format} />}
    </div>
  );
}
