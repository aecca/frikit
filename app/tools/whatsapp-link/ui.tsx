import { cn } from "cn";
import QRCode from "qrcode";
import { useEffect, useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, ExternalLinkIcon, MessageCircleIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import type { Lang } from "~/lib/paths";
import { buildWhatsAppUrl, countryDialCodes, isValidWhatsAppPhone, normalizeWhatsAppDigits } from "./logic";

const sampleUrl = "https://wa.me/51987654321";

function QrCard({ url, digits, message }: { url: string; digits: string; message: string }) {
  const t = useMessages().tools["whatsapp-link"].ui;
  const [qrPng, setQrPng] = useState<string | null>(null);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const shownUrl = url || sampleUrl;
  const ghost = !url;

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      QRCode.toDataURL(shownUrl, { width: 512, margin: 2, errorCorrectionLevel: "M" }),
      QRCode.toString(shownUrl, { type: "svg", margin: 2, errorCorrectionLevel: "M" }),
    ])
      .then(([png, svg]) => {
        if (!cancelled) {
          setQrPng(png);
          setQrSvg(svg);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrPng(null);
          setQrSvg(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [shownUrl]);

  function downloadPng() {
    if (!qrPng || ghost) return;
    const comma = qrPng.indexOf(",");
    const bin = atob(qrPng.slice(comma + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    saveBlob(new Blob([bytes], { type: "image/png" }), `whatsapp-${digits}.png`);
  }

  function downloadSvg() {
    if (!qrSvg || ghost) return;
    saveBlob(new Blob([qrSvg], { type: "image/svg+xml;charset=utf-8" }), `whatsapp-${digits}.svg`);
  }

  return (
    <aside className="grid content-start gap-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <MessageCircleIcon aria-hidden className="size-4 text-success" />
        <span>{t.qrTitle}</span>
      </div>

      <div className="grid aspect-square place-items-center overflow-hidden rounded-xl border bg-white p-4">
        {qrPng && (
          <img
            src={qrPng}
            alt={ghost ? "" : t.qrAlt}
            aria-hidden={ghost || undefined}
            className={cn("col-start-1 row-start-1 size-full max-w-60 object-contain transition-opacity duration-200", ghost && "opacity-15")}
          />
        )}
        {ghost && (
          <p className="relative col-start-1 row-start-1 max-w-[85%] rounded-2xl bg-white px-3 py-1.5 text-center text-[13px] text-balance text-zinc-500 shadow-xs ring-1 ring-black/5">
            {t.qrEmpty}
          </p>
        )}
      </div>

      {message.trim() && (
        <div className="rounded-xl rounded-tr-xs bg-success/12 px-3.5 py-2.5 text-xs leading-relaxed text-foreground">
          <p className="whitespace-pre-wrap break-words">{message.trim()}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" disabled={!qrPng || ghost} onClick={downloadPng}>
          <DownloadIcon />
          PNG
        </Button>
        <Button variant="outline" size="sm" disabled={!qrSvg || ghost} onClick={downloadSvg}>
          <DownloadIcon />
          SVG
        </Button>
      </div>
    </aside>
  );
}

export default function WhatsAppLink({ lang }: { lang: Lang }) {
  const t = useMessages().tools["whatsapp-link"].ui;
  const id = useId();
  const [country, setCountry] = useState(() => (lang === "pt" ? "BR" : lang === "en" ? "US" : "PE"));
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");

  const selectedCountry = countryDialCodes.find((item) => item.code === country) ?? countryDialCodes[0];
  const digits = normalizeWhatsAppDigits(selectedCountry.dial, phone);
  const valid = isValidWhatsAppPhone(digits);
  const url = buildWhatsAppUrl(digits, message);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="grid content-start gap-5">
        <div className="grid gap-3 sm:grid-cols-[13.5rem_minmax(0,1fr)]">
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-country`}>{t.country}</Label>
            <Select value={country} onValueChange={(next) => next && setCountry(next)}>
              <SelectTrigger id={`${id}-country`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {countryDialCodes.map((item) => (
                  <SelectItem key={item.code} value={item.code} label={item.name}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-phone`}>{t.phone}</Label>
            <Input
              id={`${id}-phone`}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={t.phonePlaceholder}
              value={phone}
              aria-invalid={phone.trim().length > 0 && !valid ? true : undefined}
              onChange={(event) => setPhone(event.target.value)}
              className="tabular-nums"
            />
          </div>
        </div>
        {phone.trim().length > 0 && !valid && (
          <p role="alert" className="-mt-2 text-xs text-destructive">
            {t.invalidPhone}
          </p>
        )}

        <div className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor={`${id}-message`}>{t.message}</Label>
            <span className="text-xs text-muted-foreground tabular-nums">{t.optional}</span>
          </div>
          <Textarea
            id={`${id}-message`}
            rows={4}
            placeholder={t.messagePlaceholder}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        </div>

        <div className="grid gap-2.5 rounded-xl border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">{t.linkLabel}</p>
          <p className="min-h-6 font-mono text-sm break-all text-foreground">
            {url || <span className="font-sans text-muted-foreground">{t.emptyHint}</span>}
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {url && <CopyButton value={url} label={t.copyLink} />}
            {url && (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border bg-background px-3 text-sm font-medium transition-colors hover:bg-accent"
              >
                <ExternalLinkIcon aria-hidden className="size-4" />
                {t.openChat}
              </a>
            )}
          </div>
        </div>
      </div>

      <QrCard url={url} digits={digits} message={message} />
    </div>
  );
}
