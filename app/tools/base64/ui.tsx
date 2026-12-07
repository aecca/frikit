import { type ComponentProps, useId, useMemo, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { CopyButton } from "~/components/copy-button";
import { FileList, FileRow } from "~/components/file-list";
import { DownloadIcon, FileIcon, XIcon } from "~/components/icons";
import { OpenFile } from "~/components/open-file";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { decodeBase64, encodeBytes, encodeText, type Variant, variants } from "~/lib/base64";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { preview, readText, utf8Length } from "~/lib/text";
import { type Content, describeContent, sniff } from "./logic";

type Mode = "encode" | "decode";

const modes: Mode[] = ["encode", "decode"];
const editableSize = 1_000_000;
const mono = "p-4 font-mono text-[13px] leading-relaxed break-all md:text-[13px]";

type Source = { name: string; size: number; type: string; bytes: Uint8Array };

type Decoded = ReturnType<typeof decodeBase64>;

function ResultText({ label, value }: { label: string; value: string }) {
  return (
    <Textarea readOnly aria-label={label} value={value} spellCheck={false} className={`max-h-96 min-h-16 ${mono}`} />
  );
}

function EncodedResult({ lang, encoded, size, source }: { lang: Lang; encoded: string; size: number; source: Source | null }) {
  const t = useMessages().tools.base64.ui;
  const locale = useNumberLocale(lang);
  const shown = useMemo(() => preview(encoded), [encoded]);
  return (
    <div className="grid gap-3">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-muted-foreground tabular-nums">
          {formatBytes(size, locale)} → {formatBytes(encoded.length, locale)}
        </p>
        <div className="flex gap-2">
          <CopyButton value={encoded} />
          {source && (
            <Button
              variant="outline"
              onClick={() => saveBlob(new Blob([encoded], { type: "text/plain" }), `${baseName(source.name)}-base64.txt`)}
            >
              <DownloadIcon />
              {t.downloadText}
            </Button>
          )}
        </div>
      </div>
      <ResultText label={t.result} value={shown.text} />
      {shown.cut && <p className="text-sm text-muted-foreground">{t.cut}</p>}
    </div>
  );
}

function DecodedText({ lang, bytes, content, text }: { lang: Lang; bytes: Uint8Array<ArrayBuffer>; content: Content; text: string }) {
  const t = useMessages().tools.base64.ui;
  const locale = useNumberLocale(lang);
  const shown = useMemo(() => preview(text), [text]);
  return (
    <div className="grid gap-3">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-muted-foreground tabular-nums">
          {content.extension === "txt" ? t.plainText : content.extension.toUpperCase()} · {formatBytes(bytes.length, locale)}
        </p>
        <div className="flex gap-2">
          <CopyButton value={text} />
          <Button
            variant="outline"
            onClick={() => saveBlob(new Blob([bytes], { type: content.mime }), `${t.file}.${content.extension}`)}
          >
            <DownloadIcon />
            {t.download}
          </Button>
        </div>
      </div>
      <ResultText label={t.result} value={shown.text} />
      {shown.cut && <p className="text-sm text-muted-foreground">{t.cut}</p>}
    </div>
  );
}

function DecodedFile({ lang, bytes, content }: { lang: Lang; bytes: Uint8Array<ArrayBuffer>; content: Content }) {
  const t = useMessages().tools.base64.ui;
  const locale = useNumberLocale(lang);
  const [dimensions, setDimensions] = useState<{ url: string; width: number; height: number } | null>(null);
  const name = `${t.file}.${content.extension}`;
  const image = content.mime.startsWith("image/");
  const blob = useMemo(() => new Blob([bytes], { type: content.mime }), [bytes, content.mime]);
  const shownUrl = useObjectUrl(image ? blob : null);
  const meta = [
    content.extension === "bin" ? t.unknown : content.extension.toUpperCase(),
    dimensions && dimensions.url === shownUrl ? `${dimensions.width} × ${dimensions.height}` : null,
    formatBytes(bytes.length, locale),
  ].filter(Boolean);

  return (
    <div className="grid gap-4">
      {shownUrl && (
        <img
          src={shownUrl}
          alt={t.preview}
          onLoad={(event) =>
            setDimensions({ url: shownUrl, width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })
          }
          className="max-h-80 w-fit max-w-full rounded-lg border bg-muted object-contain"
        />
      )}
      <FileList>
        <FileRow icon={<FileIcon />} name={name} meta={meta.join(" · ")}>
          <Button variant="outline" onClick={() => saveBlob(blob, name)}>
            <DownloadIcon />
            {t.download}
          </Button>
        </FileRow>
      </FileList>
      {image && <ContinueWith files={() => [new File([blob], name, { type: content.mime })]} />}
    </div>
  );
}

function DecodedResult({ lang, bytes, content }: { lang: Lang; bytes: Uint8Array<ArrayBuffer>; content: Content }) {
  if (content.text === null || content.mime.startsWith("image/")) {
    return <DecodedFile lang={lang} bytes={bytes} content={content} />;
  }
  return content.text ? <DecodedText lang={lang} bytes={bytes} content={content} text={content.text} /> : null;
}

function DecodeProblem({ id, locale, decoded }: { id: string; locale: string; decoded: Extract<Decoded, { ok: false }> }) {
  const t = useMessages().tools.base64.ui;
  return (
    <p id={`${id}-status`} aria-live="polite" className="flex items-start gap-2 text-pretty">
      <span aria-hidden="true" className="pt-0.5">
        <StatusMark ok={false} label={t.invalid} />
      </span>
      {decoded.problem === "character"
        ? t.character(decoded.found ?? "", formatNumber(decoded.position ?? 0, locale))
        : t.length}
    </p>
  );
}

function SourceField({
  id,
  locale,
  label,
  file,
  invalid,
  onClear,
  ...props
}: ComponentProps<typeof Textarea> & {
  id: string;
  locale: string;
  label: string;
  file: { name: string; size: number } | null;
  invalid?: boolean;
  onClear: () => void;
}) {
  const t = useMessages().tools.base64.ui;
  if (file) {
    return (
      <FileList>
        <FileRow icon={<FileIcon />} name={file.name} meta={formatBytes(file.size, locale)}>
          <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${file.name}`} onClick={onClear}>
            <XIcon />
          </Button>
        </FileRow>
      </FileList>
    );
  }
  return (
    <div>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Textarea
        id={id}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={invalid ? `${id}-status` : undefined}
        {...props}
      />
    </div>
  );
}

export default function Base64({ lang }: { lang: Lang }) {
  const t = useMessages().tools.base64.ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [mode, setMode] = useState<Mode>("encode");
  const [variant, setVariant] = useState<Variant>("standard");
  const [text, setText] = useState("");
  const [source, setSource] = useState<Source | null>(null);
  const [input, setInput] = useState("");
  const [inputFile, setInputFile] = useState<{ name: string; size: number } | null>(null);
  const [unreadable, setUnreadable] = useState(false);

  const encoded = useMemo(() => {
    if (source) return encodeBytes(source.bytes, variant, source.type);
    return text ? encodeText(text, variant) : "";
  }, [source, text, variant]);
  const decoded = useMemo(() => (input.trim() ? decodeBase64(input) : null), [input]);
  const content = useMemo(
    () => (decoded?.ok && decoded.bytes.length > 0 ? describeContent(decoded.bytes, decoded.declared) : null),
    [decoded],
  );
  const problem = decoded && !decoded.ok ? decoded : null;

  async function open(file: File) {
    const buffer = await file.arrayBuffer().catch(() => null);
    setUnreadable(buffer === null);
    if (buffer === null) return;
    const bytes = new Uint8Array(buffer);
    if (mode === "decode") {
      const found = readText(bytes);
      if (found !== null && found.trim() && decodeBase64(found).ok) {
        setInput(found);
        setInputFile(found.length > editableSize ? { name: file.name, size: file.size } : null);
        return;
      }
    }
    setMode("encode");
    setSource({ name: file.name, size: file.size, type: file.type || sniff(bytes)?.mime || "application/octet-stream", bytes });
  }

  function changeInput(next: string) {
    setInput(next);
    if (!next) setInputFile(null);
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <SegmentedControl
          aria-label={t.mode}
          value={mode}
          onValueChange={setMode}
          options={modes.map((value) => ({ value, label: t.modes[value] }))}
        />
        {mode === "encode" && (
          <div className="flex items-center gap-2.5">
            <Label htmlFor={`${id}-variant`} className="font-normal text-muted-foreground">
              {t.variant}
            </Label>
            <Select
              items={variants.map((value) => ({ value, label: t.variants[value] }))}
              value={variant}
              onValueChange={(next: Variant | null) => next && setVariant(next)}
            >
              <SelectTrigger id={`${id}-variant`} size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {variants.map((value) => (
                  <SelectItem key={value} value={value} label={t.variants[value]}>
                    {t.variants[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <OpenFile onFile={open} className="ml-auto" />
      </div>
      {unreadable && (
        <p role="alert" className="text-sm text-destructive">
          {t.unreadable}
        </p>
      )}
      {mode === "encode" ? (
        <>
          <SourceField
            id={id}
            locale={locale}
            label={t.text}
            file={source}
            onClear={() => setSource(null)}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t.textPlaceholder}
            className="max-h-96 min-h-32 p-4"
          />
          {encoded && (
            <EncodedResult lang={lang} encoded={encoded} size={source ? source.size : utf8Length(text)} source={source} />
          )}
        </>
      ) : (
        <>
          <SourceField
            id={id}
            locale={locale}
            label={t.base64}
            file={inputFile}
            invalid={problem !== null}
            onClear={() => changeInput("")}
            value={input}
            onChange={(event) => changeInput(event.target.value)}
            placeholder={t.base64Placeholder}
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            className={`max-h-96 min-h-32 ${mono}`}
          />
          {problem && <DecodeProblem id={id} locale={locale} decoded={problem} />}
          {decoded?.ok && content && <DecodedResult lang={lang} bytes={decoded.bytes} content={content} />}
        </>
      )}
    </div>
  );
}
