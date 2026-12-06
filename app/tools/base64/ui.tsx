import { DownloadIcon, FileIcon, XIcon } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { CopyButton } from "~/components/copy-button";
import { FileList, FileRow } from "~/components/file-list";
import { OpenFile } from "~/components/open-file";
import { StatusMark } from "~/components/status-mark";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { decodeBase64, encodeBytes, encodeText, type Variant, variants } from "~/lib/base64";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { preview, readText, utf8Length } from "~/lib/text";
import { type Content, describeContent, sniff } from "./logic";

type Mode = "encode" | "decode";

const modes: Mode[] = ["encode", "decode"];
const editableSize = 1_000_000;
const mono = "p-4 font-mono text-[13px] leading-relaxed break-all md:text-[13px]";

const texts = {
  es: {
    mode: "Acción",
    modes: { encode: "Codificar", decode: "Decodificar" },
    variant: "Formato",
    variants: { standard: "Estándar", url: "Para URL", dataUrl: "URL de datos" },
    text: "Texto",
    textPlaceholder: "Escribe o pega el texto",
    base64: "Base64",
    base64Placeholder: "Pega el Base64 o una URL de datos (data:…)",
    result: "Resultado",
    unreadable: "No se pudo abrir ese archivo.",
    remove: "Quitar",
    download: "Descargar",
    downloadText: "Descargar .txt",
    cut: "Aquí se ve solo el comienzo. Copia o descarga el resultado completo.",
    invalid: "No es Base64",
    character: (found: string, position: string) => `Esto no es Base64: tiene «${found}» en la posición ${position}.`,
    length: "Le falta o le sobra un carácter. Revisa que lo hayas copiado completo.",
    plainText: "Texto",
    unknown: "Tipo desconocido",
    file: "archivo",
    preview: "Vista previa de la imagen",
  },
  pt: {
    mode: "Ação",
    modes: { encode: "Codificar", decode: "Decodificar" },
    variant: "Formato",
    variants: { standard: "Padrão", url: "Para URL", dataUrl: "URL de dados" },
    text: "Texto",
    textPlaceholder: "Digite ou cole o texto",
    base64: "Base64",
    base64Placeholder: "Cole o Base64 ou uma URL de dados (data:…)",
    result: "Resultado",
    unreadable: "Não foi possível abrir esse arquivo.",
    remove: "Remover",
    download: "Baixar",
    downloadText: "Baixar .txt",
    cut: "Aqui aparece só o começo. Copie ou baixe o resultado completo.",
    invalid: "Não é Base64",
    character: (found: string, position: string) => `Isto não é Base64: tem «${found}» na posição ${position}.`,
    length: "Falta ou sobra um caractere. Confira se você copiou tudo.",
    plainText: "Texto",
    unknown: "Tipo desconhecido",
    file: "arquivo",
    preview: "Prévia da imagem",
  },
  en: {
    mode: "Action",
    modes: { encode: "Encode", decode: "Decode" },
    variant: "Format",
    variants: { standard: "Standard", url: "URL-safe", dataUrl: "Data URL" },
    text: "Text",
    textPlaceholder: "Type or paste the text",
    base64: "Base64",
    base64Placeholder: "Paste the Base64 or a data URL (data:…)",
    result: "Result",
    unreadable: "That file couldn't be opened.",
    remove: "Remove",
    download: "Download",
    downloadText: "Download .txt",
    cut: "Only the beginning is shown here. Copy or download the full result.",
    invalid: "Not Base64",
    character: (found: string, position: string) => `This isn't Base64: it has “${found}” at position ${position}.`,
    length: "A character is missing or extra. Check that you copied all of it.",
    plainText: "Text",
    unknown: "Unknown type",
    file: "file",
    preview: "Image preview",
  },
};

type Source = { name: string; size: number; type: string; bytes: Uint8Array };

function ResultText({ label, value }: { label: string; value: string }) {
  return (
    <Textarea readOnly aria-label={label} value={value} spellCheck={false} className={`max-h-96 min-h-16 ${mono}`} />
  );
}

function DecodedFile({ lang, bytes, content }: { lang: Lang; bytes: Uint8Array<ArrayBuffer>; content: Content }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const [url, setUrl] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{ url: string; width: number; height: number } | null>(null);
  const name = `${t.file}.${content.extension}`;
  const image = content.mime.startsWith("image/");
  const blob = useMemo(() => new Blob([bytes], { type: content.mime }), [bytes, content.mime]);

  useEffect(() => {
    if (!image) return;
    const created = URL.createObjectURL(blob);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [blob, image]);

  const shownUrl = image ? url : null;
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

export default function Base64({ lang }: { lang: Lang }) {
  const t = texts[lang];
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
  const encodedPreview = useMemo(() => preview(encoded), [encoded]);
  const decoded = useMemo(() => (input.trim() ? decodeBase64(input) : null), [input]);
  const content = useMemo(
    () => (decoded?.ok && decoded.bytes.length > 0 ? describeContent(decoded.bytes, decoded.declared) : null),
    [decoded],
  );
  const decodedPreview = useMemo(() => (content?.text ? preview(content.text) : null), [content]);
  const view = content === null ? null : content.text === null || content.mime.startsWith("image/") ? "file" : "text";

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

  function fileRow(file: { name: string; size: number }, clear: () => void) {
    return (
      <FileList>
        <FileRow icon={<FileIcon />} name={file.name} meta={formatBytes(file.size, locale)}>
          <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${file.name}`} onClick={clear}>
            <XIcon />
          </Button>
        </FileRow>
      </FileList>
    );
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
        <OpenFile lang={lang} onFile={open} className="ml-auto" />
      </div>
      {unreadable && (
        <p role="alert" className="text-sm text-destructive">
          {t.unreadable}
        </p>
      )}
      {mode === "encode" ? (
        <>
          {source ? (
            fileRow(source, () => setSource(null))
          ) : (
            <div>
              <label htmlFor={id} className="sr-only">
                {t.text}
              </label>
              <Textarea
                id={id}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder={t.textPlaceholder}
                className="max-h-96 min-h-32 p-4"
              />
            </div>
          )}
          {encoded && (
            <div className="grid gap-3">
              <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <p className="text-muted-foreground tabular-nums">
                  {formatBytes(source ? source.size : utf8Length(text), locale)} →{" "}
                  {formatBytes(encoded.length, locale)}
                </p>
                <div className="flex gap-2">
                  <CopyButton lang={lang} value={encoded} />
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
              <ResultText label={t.result} value={encodedPreview.text} />
              {encodedPreview.cut && <p className="text-sm text-muted-foreground">{t.cut}</p>}
            </div>
          )}
        </>
      ) : (
        <>
          {inputFile ? (
            fileRow(inputFile, () => changeInput(""))
          ) : (
            <div>
              <label htmlFor={id} className="sr-only">
                {t.base64}
              </label>
              <Textarea
                id={id}
                value={input}
                onChange={(event) => changeInput(event.target.value)}
                placeholder={t.base64Placeholder}
                spellCheck={false}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                aria-invalid={decoded && !decoded.ok ? true : undefined}
                aria-describedby={decoded && !decoded.ok ? `${id}-status` : undefined}
                className={`max-h-96 min-h-32 ${mono}`}
              />
            </div>
          )}
          {decoded && !decoded.ok && (
            <p id={`${id}-status`} aria-live="polite" className="flex items-start gap-2 text-pretty">
              <span aria-hidden="true" className="pt-0.5">
                <StatusMark ok={false} label={t.invalid} />
              </span>
              {decoded.problem === "character"
                ? t.character(decoded.found ?? "", formatNumber(decoded.position ?? 0, locale))
                : t.length}
            </p>
          )}
          {decoded?.ok && content && view === "file" && (
            <DecodedFile lang={lang} bytes={decoded.bytes} content={content} />
          )}
          {decoded?.ok && content?.text && decodedPreview && view === "text" && (
            <div className="grid gap-3">
              <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <p className="text-muted-foreground tabular-nums">
                  {content.extension === "txt" ? t.plainText : content.extension.toUpperCase()} ·{" "}
                  {formatBytes(decoded.bytes.length, locale)}
                </p>
                <div className="flex gap-2">
                  <CopyButton lang={lang} value={content.text} />
                  <Button
                    variant="outline"
                    onClick={() =>
                      saveBlob(
                        new Blob([decoded.bytes], { type: content.mime }),
                        `${t.file}.${content.extension}`,
                      )
                    }
                  >
                    <DownloadIcon />
                    {t.download}
                  </Button>
                </div>
              </div>
              <ResultText label={t.result} value={decodedPreview.text} />
              {decodedPreview.cut && <p className="text-sm text-muted-foreground">{t.cut}</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
