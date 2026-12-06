import { useEffect, useId, useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { StatusMark } from "~/components/status-mark";
import { Textarea } from "~/components/ui/textarea";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { claims, claimTime, type Decoded, decodeJwt, type JwtProblem, relative, type Section, validity } from "./logic";

const texts = {
  es: {
    label: "Token JWT",
    placeholder: "Pega el token (eyJ…)",
    unverified: "La firma no se verifica: aquí ves lo que dice el token, no si es auténtico.",
    unsigned: "Este token no tiene firma: cualquiera pudo haberlo escrito.",
    valid: (when: string) => `Vigente: vence ${when}`,
    expired: (when: string) => `Venció ${when}`,
    early: (when: string) => `Todavía no es válido: empieza ${when}`,
    open: "No tiene fecha de vencimiento",
    claims: { iss: "Emisor", sub: "Sujeto", aud: "Audiencia", iat: "Emitido", nbf: "Válido desde", exp: "Vence" },
    sections: { payload: "Contenido", header: "Encabezado" },
    unreadable: "No se pudo leer",
    parts: "Esto no parece un JWT: un token tiene tres partes separadas por puntos.",
    encrypted: "Este token está cifrado (JWE): no se puede leer sin su clave.",
    base64: {
      header: "El encabezado está dañado. Revisa que hayas copiado el token completo.",
      payload: "El contenido está dañado. Revisa que hayas copiado el token completo.",
    },
    json: { header: "El encabezado no es un objeto JSON.", payload: "El contenido no es un objeto JSON." },
  },
  pt: {
    label: "Token JWT",
    placeholder: "Cole o token (eyJ…)",
    unverified: "A assinatura não é verificada: aqui você vê o que o token diz, não se ele é autêntico.",
    unsigned: "Este token não tem assinatura: qualquer pessoa pode tê-lo escrito.",
    valid: (when: string) => `Válido: expira ${when}`,
    expired: (when: string) => `Expirou ${when}`,
    early: (when: string) => `Ainda não é válido: começa ${when}`,
    open: "Não tem data de expiração",
    claims: { iss: "Emissor", sub: "Sujeito", aud: "Audiência", iat: "Emitido em", nbf: "Válido a partir de", exp: "Expira em" },
    sections: { payload: "Conteúdo", header: "Cabeçalho" },
    unreadable: "Não foi possível ler",
    parts: "Isto não parece um JWT: um token tem três partes separadas por pontos.",
    encrypted: "Este token está criptografado (JWE): não dá para ler sem a chave.",
    base64: {
      header: "O cabeçalho está danificado. Confira se você copiou o token inteiro.",
      payload: "O conteúdo está danificado. Confira se você copiou o token inteiro.",
    },
    json: { header: "O cabeçalho não é um objeto JSON.", payload: "O conteúdo não é um objeto JSON." },
  },
  en: {
    label: "JWT",
    placeholder: "Paste the token (eyJ…)",
    unverified: "The signature isn't verified: this shows what the token says, not whether it's genuine.",
    unsigned: "This token has no signature: anyone could have written it.",
    valid: (when: string) => `Valid: expires ${when}`,
    expired: (when: string) => `Expired ${when}`,
    early: (when: string) => `Not valid yet: starts ${when}`,
    open: "It has no expiry date",
    claims: { iss: "Issuer", sub: "Subject", aud: "Audience", iat: "Issued", nbf: "Not before", exp: "Expires" },
    sections: { payload: "Payload", header: "Header" },
    unreadable: "Couldn't read it",
    parts: "This doesn't look like a JWT: a token has three parts separated by dots.",
    encrypted: "This token is encrypted (JWE): it can't be read without its key.",
    base64: {
      header: "The header is damaged. Check that you copied the whole token.",
      payload: "The payload is damaged. Check that you copied the whole token.",
    },
    json: { header: "The header isn't a JSON object.", payload: "The payload isn't a JSON object." },
  },
};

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

function Block({ lang, title, decoded }: { lang: Lang; title: string; decoded: Decoded }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <div className="flex items-center justify-between gap-4">
        <h2 id={id} className="font-medium">
          {title}
        </h2>
        <CopyButton lang={lang} size="sm" value={decoded.text} />
      </div>
      <pre className="overflow-x-auto rounded-lg border bg-card p-4 font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-all">
        {decoded.text}
      </pre>
    </section>
  );
}

export default function JwtDecoder({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const [token, setToken] = useState("");
  const jwt = useMemo(() => (token.trim() ? decodeJwt(token) : null), [token]);
  const now = useNow(jwt?.ok === true);
  const dates = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "medium" }), [locale]);
  const relativeTime = useMemo(() => new Intl.RelativeTimeFormat(locale, { numeric: "auto" }), [locale]);

  function when(time: number) {
    const { value, unit } = relative(now, time);
    return relativeTime.format(value, unit);
  }

  function problem(kind: JwtProblem, section: Section = "payload") {
    return kind === "base64" || kind === "json" ? t[kind][section] : t[kind];
  }

  const payload = jwt?.ok ? jwt.payload.data : null;
  const state = payload ? validity(payload, now) : null;
  const expires = payload ? claimTime(payload, "exp") : null;
  const starts = payload ? claimTime(payload, "nbf") : null;
  const present = payload ? claims.filter((claim) => claim in payload) : [];
  const status =
    state === "valid" && expires !== null
      ? t.valid(when(expires))
      : state === "expired" && expires !== null
        ? t.expired(when(expires))
        : state === "early" && starts !== null
          ? t.early(when(starts))
          : t.open;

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
      {jwt?.ok && payload && state && (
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
          <Block lang={lang} title={t.sections.payload} decoded={jwt.payload} />
          <Block lang={lang} title={t.sections.header} decoded={jwt.header} />
        </>
      )}
    </div>
  );
}
