import { cn } from "cn";
import { ArrowUpRightIcon, CameraIcon, CheckIcon, CopyIcon, ImageIcon, ImageOffIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { useMessages } from "~/i18n/context";
import { useBrowserValue } from "~/lib/browser";
import { usePreviews } from "~/lib/codecs/thumbnail";
import { isHeif } from "~/lib/codecs/types";
import { hasFiles } from "~/lib/handoff";
import { keyed } from "~/lib/keys";
import type { Lang } from "~/lib/paths";
import { Camera } from "./camera";
import { type Code, type Content, readContent, securityLabel } from "./logic";
import { createReader, ReadError, type Reader, type ReadProblem } from "./reader";

type Source = "camera" | "image";
type Picked = { id: string; file: File; preview?: string; codes?: Code[]; problem?: ReadProblem };

function isTouch() {
  return matchMedia("(pointer: coarse)").matches;
}

function lazyReader() {
  let reader: Reader | undefined;
  return {
    get: () => (reader ??= createReader()),
    close: () => {
      reader?.close();
      reader = undefined;
    },
  };
}

function FieldCopy({ label, value }: { label: string; value: string }) {
  const app = useMessages().app;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={`${copied ? app.copied : app.copy}: ${label}`}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </Button>
  );
}

type Row = { label: string; value: string; copy?: boolean };

function Fields({ rows }: { rows: Row[] }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
      {keyed(rows, (row) => `${row.label}: ${row.value}`).map(({ key, item: row }) => (
        <div key={key} className="contents">
          <dt className="text-sm text-muted-foreground">{row.label}</dt>
          <dd className="py-1 font-medium break-words">{row.value}</dd>
          <div className="min-h-7">{row.copy && <FieldCopy label={row.label} value={row.value} />}</div>
        </div>
      ))}
    </dl>
  );
}

function Body({ content }: { content: Content }) {
  const { app, tools } = useMessages();
  const t = tools["qr-scanner"].ui;
  switch (content.kind) {
    case "link":
      return (
        <div className="grid gap-3">
          <p className="rounded-lg bg-muted px-3 py-2 font-mono text-sm break-all">{content.url}</p>
          <p className="text-sm text-muted-foreground">
            {t.goesTo} <span className="font-medium break-all text-foreground">{content.host}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <a href={content.url} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "outline" }))}>
              {t.open}
              <ArrowUpRightIcon aria-hidden />
              <span className="sr-only">{app.newTab}</span>
            </a>
            <CopyButton value={content.url} />
          </div>
        </div>
      );
    case "wifi":
      return (
        <div className="grid gap-2">
          <Fields
            rows={[
              { label: t.network, value: content.ssid, copy: true },
              { label: t.security, value: content.security ? securityLabel(content.security) : t.noPassword },
              ...(content.password ? [{ label: t.password, value: content.password, copy: true }] : []),
            ]}
          />
          {content.hidden && <p className="text-sm text-muted-foreground">{t.hidden}</p>}
        </div>
      );
    case "contact":
      return (
        <Fields
          rows={[
            ...(content.name ? [{ label: t.name, value: content.name, copy: true }] : []),
            ...(content.organization ? [{ label: t.organization, value: content.organization }] : []),
            ...content.phones.map((phone) => ({ label: t.phone, value: phone, copy: true })),
            ...content.emails.map((email) => ({ label: t.email, value: email, copy: true })),
          ]}
        />
      );
    case "text":
      return (
        <div className="grid justify-items-start gap-3">
          <p className="max-h-72 w-full overflow-auto whitespace-pre-wrap break-words">{content.text}</p>
          <CopyButton value={content.text} />
        </div>
      );
  }
}

function Results({ codes }: { codes: Code[] }) {
  const t = useMessages().tools["qr-scanner"].ui;
  return (
    <div className="grid gap-4">
      {codes.length > 1 && <p className="text-sm text-muted-foreground">{t.count(codes.length)}</p>}
      <ul className="grid divide-y">
        {codes.map((code) => {
          const content = readContent(code.text);
          return (
            <li key={`${code.format}: ${code.text}`} className="grid gap-3 py-5 first:pt-0 last:pb-0">
              <p className="text-[13px] text-muted-foreground">
                {content.kind === "text" ? code.format : `${code.format} · ${t.kinds[content.kind]}`}
              </p>
              <Body content={content} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function QrScanner({ lang }: { lang: Lang }) {
  const { app, tools } = useMessages();
  const t = tools["qr-scanner"].ui;
  const touch = useBrowserValue(isTouch, false);
  const [handed] = useState(() => hasFiles(["image"]));
  const [chosen, setChosen] = useState<Source>();
  const [reader] = useState(lazyReader);
  const [picked, setPicked] = useState<Picked>();
  const [scanned, setScanned] = useState<Code>();
  const results = useRef<HTMLDivElement>(null);
  const latest = useRef<string>(undefined);
  const source = chosen ?? (touch && !handed ? "camera" : "image");
  const previews = usePreviews();

  useEffect(() => () => reader.close(), [reader]);

  function read(id: string, file: File) {
    reader
      .get()
      .readFile(file, isHeif(file))
      .then(
        ({ codes, preview }) => {
          if (latest.current !== id) return;
          const shown = preview && previews.track(preview);
          setPicked((current) => (current?.id === id ? { ...current, codes, preview: current.preview ?? shown } : current));
        },
        (error: unknown) => {
          const problem = error instanceof ReadError ? error.problem : "failed";
          setPicked((current) => (current?.id === id ? { ...current, problem } : current));
        },
      );
  }

  function pick(files: File[]) {
    const [file] = files;
    if (!file) return;
    const id = crypto.randomUUID();
    latest.current = id;
    previews.release(picked?.preview);
    setPicked({ id, file, preview: previews.direct(file) });
    read(id, file);
  }

  function retry() {
    if (!picked) return;
    setPicked({ ...picked, problem: undefined });
    read(picked.id, picked.file);
  }

  function found(code: Code) {
    setScanned(code);
    requestAnimationFrame(() => results.current?.scrollIntoView({ block: "nearest" }));
  }

  function imageResult() {
    if (!picked) return null;
    if (picked.problem === "unreadable") return <p className="text-destructive">{t.unreadable}</p>;
    if (picked.problem) {
      return (
        <div className="grid justify-items-start gap-3">
          <p className="text-destructive">{t.failed}</p>
          <Button variant="outline" onClick={retry}>
            {app.retry}
          </Button>
        </div>
      );
    }
    if (!picked.codes) return <p className="text-muted-foreground">{t.searching}</p>;
    if (picked.codes.length === 0) return <p className="text-pretty text-muted-foreground">{t.none}</p>;
    return <Results codes={picked.codes} />;
  }

  return (
    <Tabs value={source} onValueChange={(value) => setChosen(value === "camera" ? "camera" : "image")}>
      <TabsList variant="line" className="-ml-1.5">
        <TabsTrigger value="camera" className="px-2 text-[15px]">
          <CameraIcon />
          {t.camera}
        </TabsTrigger>
        <TabsTrigger value="image" className="px-2 text-[15px]">
          <ImageIcon />
          {t.image}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="camera" className="pt-6 text-base">
        <div className="grid gap-8 md:grid-cols-2">
          <Camera reader={reader.get} onFound={found} onImage={() => setChosen("image")} />
          <div ref={results} aria-live="polite" className="scroll-mt-6">
            {scanned ? (
              <Results codes={[scanned]} />
            ) : (
              <p className="text-pretty text-muted-foreground">{t.hint}</p>
            )}
          </div>
        </div>
      </TabsContent>
      <TabsContent value="image" className="pt-6 text-base">
        {picked ? (
          <div className="grid gap-8 md:grid-cols-2">
            <div className="grid content-start gap-3">
              <div className="flex h-64 items-center justify-center overflow-hidden rounded-xl bg-muted p-4 sm:h-80">
                {picked.preview && picked.problem !== "unreadable" ? (
                  <img
                    src={picked.preview}
                    alt=""
                    className="max-h-full max-w-full object-contain"
                    onError={(event) => {
                      event.currentTarget.hidden = true;
                    }}
                  />
                ) : picked.problem === "unreadable" ? (
                  <ImageOffIcon className="size-8 stroke-[1.5] text-muted-foreground" />
                ) : (
                  <ImageIcon className="size-8 stroke-[1.5] text-muted-foreground" />
                )}
              </div>
              <div className="flex items-center gap-3">
                <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground" title={picked.file.name}>
                  {picked.file.name}
                </p>
                <FileDrop lang={lang} kind="image" compact onFiles={pick} />
              </div>
            </div>
            <div aria-live="polite">{imageResult()}</div>
          </div>
        ) : (
          <FileDrop lang={lang} kind="image" onFiles={pick} />
        )}
      </TabsContent>
    </Tabs>
  );
}
