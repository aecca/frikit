import { useEffect, useId, useMemo, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { StatusMark } from "~/components/status-mark";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  claims,
  claimTime,
  type Decoded,
  decodeJwt,
  type Jwt,
  type JwtProblem,
  relative,
  type Section,
  validity,
} from "./logic";

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

function claimText(value: unknown) {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value.join(", ");
  return JSON.stringify(value);
}

function readable(text: string) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

function Block({ title, decoded }: { title: string; decoded: Decoded }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <div className="flex items-center justify-between gap-4">
        <h2 id={id} className="font-medium">
          {title}
        </h2>
        <CopyButton size="sm" value={decoded.text} />
      </div>
      <CodeView code={readable(decoded.text)} language="json" ariaLabel={title} wrap />
    </section>
  );
}

function TokenDetails({
  id,
  jwt,
  now,
  dates,
  relativeTime,
}: {
  id: string;
  jwt: Extract<Jwt, { ok: true }>;
  now: number;
  dates: Intl.DateTimeFormat;
  relativeTime: Intl.RelativeTimeFormat;
}) {
  const t = useMessages().tools["jwt-decoder"].ui;
  const payload = jwt.payload.data;
  const state = validity(payload, now);
  const expires = claimTime(payload, "exp");
  const starts = claimTime(payload, "nbf");
  const present = claims.filter((claim) => claim in payload);

  function when(time: number) {
    const { value, unit } = relative(now, time);
    return relativeTime.format(value, unit);
  }

  const status =
    state === "valid" && expires !== null
      ? t.valid(when(expires))
      : state === "expired" && expires !== null
        ? t.expired(when(expires))
        : state === "early" && starts !== null
          ? t.early(when(starts))
          : t.open;

  return (
    <>
      <div id={`${id}-status`} aria-live="polite" className="grid gap-1.5">
        <p className="flex items-start gap-2 font-medium text-pretty">
          {state !== "open" && (
            <span aria-hidden="true" className="pt-0.5">
              <StatusMark ok={state === "valid"} label={status} />
            </span>
          )}
          {status}
        </p>
        <p className="text-sm text-muted-foreground text-pretty">{jwt.signed ? t.unverified : t.unsigned}</p>
      </div>
      {present.length > 0 && (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2.5 border-y py-4">
          {present.map((claim) => {
            const time = claimTime(payload, claim);
            return (
              <div key={claim} className="col-span-2 grid grid-cols-subgrid">
                <dt className="flex items-baseline gap-2 text-muted-foreground">
                  {t.claims[claim]}
                  <code className="font-mono text-[12px] text-muted-foreground/70">{claim}</code>
                </dt>
                <dd className="min-w-0 break-words">
                  {time === null ? (
                    claimText(payload[claim])
                  ) : (
                    <>
                      {dates.format(time)}
                      <span className="text-muted-foreground"> · {when(time)}</span>
                    </>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      <Block title={t.sections.payload} decoded={jwt.payload} />
      <Block title={t.sections.header} decoded={jwt.header} />
    </>
  );
}

export default function JwtDecoder({ lang }: { lang: Lang }) {
  const t = useMessages().tools["jwt-decoder"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [token, setToken] = useState("");
  const jwt = useMemo(() => (token.trim() ? decodeJwt(token) : null), [token]);
  const now = useNow(jwt?.ok === true);
  const dates = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "medium" }), [locale]);
  const relativeTime = useMemo(() => new Intl.RelativeTimeFormat(locale, { numeric: "auto" }), [locale]);

  function problem(kind: JwtProblem, section: Section = "payload") {
    return kind === "base64" || kind === "json" ? t[kind][section] : t[kind];
  }

  return (
    <div className="grid gap-6">
      <div>
        <label htmlFor={id} className="sr-only">
          {t.label}
        </label>
        <Textarea
          id={id}
          value={token}
          onChange={(event) => setToken(event.target.value)}
          placeholder={t.placeholder}
          spellCheck={false}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          aria-invalid={jwt && !jwt.ok ? true : undefined}
          aria-describedby={jwt ? `${id}-status` : undefined}
          className="max-h-60 min-h-24 p-4 font-mono text-[13px] leading-relaxed break-all md:text-[13px]"
        />
      </div>
      {jwt && !jwt.ok && (
        <p id={`${id}-status`} aria-live="polite" className="flex items-start gap-2 text-pretty">
          <span aria-hidden="true" className="pt-0.5">
            <StatusMark ok={false} label={t.unreadable} />
          </span>
          {problem(jwt.problem, jwt.section)}
        </p>
      )}
      {jwt?.ok && <TokenDetails id={id} jwt={jwt} now={now} dates={dates} relativeTime={relativeTime} />}
    </div>
  );
}
