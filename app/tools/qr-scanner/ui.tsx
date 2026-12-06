import { cn } from "cn";
import { ArrowUpRightIcon, CameraIcon, CheckIcon, CopyIcon, ImageIcon, ImageOffIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { Button, buttonVariants } from "~/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { useBrowserValue } from "~/lib/browser";
import { usePreviews } from "~/lib/codecs/thumbnail";
import { isHeif } from "~/lib/codecs/types";
import { hasFiles } from "~/lib/handoff";
import { ui } from "~/lib/i18n";
import type { Lang } from "~/lib/paths";
import { Camera } from "./camera";
import { type Code, type Content, readContent, securityLabel } from "./logic";
import { createReader, ReadError, type Reader, type ReadProblem } from "./reader";

type Source = "camera" | "image";
type Picked = { id: string; file: File; preview?: string; codes?: Code[]; problem?: ReadProblem };

const texts = {
  es: {
    camera: "Cámara",
    image: "Imagen",
    hint: "Apunta la cámara a un código QR o de barras. Lo que diga aparecerá aquí.",
    searching: "Buscando códigos…",
    count: (count: number) => `Encontramos ${count} códigos.`,
    none: "No encontramos códigos en esta imagen. Prueba con una foto más nítida y con el código completo.",
    unreadable: "No se pudo abrir esta imagen.",
    failed: "No se pudo preparar el lector. Vuelve a intentarlo.",
    kinds: { link: "Enlace", wifi: "Wifi", contact: "Contacto" },
    goesTo: "Lleva a",
    open: "Abrir enlace",
    network: "Red",
    security: "Seguridad",
    noPassword: "Sin contraseña",
    password: "Contraseña",
    hidden: "Red oculta",
    name: "Nombre",
    organization: "Empresa",
    phone: "Teléfono",
    email: "Correo",
  },
  pt: {
    camera: "Câmera",
    image: "Imagem",
    hint: "Aponte a câmera para um QR Code ou código de barras. O conteúdo vai aparecer aqui.",
    searching: "Procurando códigos…",
    count: (count: number) => `Encontramos ${count} códigos.`,
    none: "Não encontramos códigos nesta imagem. Tente uma foto mais nítida e com o código inteiro.",
    unreadable: "Não foi possível abrir esta imagem.",
    failed: "Não foi possível preparar o leitor. Tente de novo.",
    kinds: { link: "Link", wifi: "Wi-Fi", contact: "Contato" },
    goesTo: "Leva para",
    open: "Abrir link",
    network: "Rede",
    security: "Segurança",
    noPassword: "Sem senha",
    password: "Senha",
    hidden: "Rede oculta",
    name: "Nome",
    organization: "Empresa",
    phone: "Telefone",
    email: "E-mail",
  },
  en: {
    camera: "Camera",
    image: "Image",
    hint: "Point the camera at a QR code or barcode. What it says will show up here.",
    searching: "Looking for codes…",
    count: (count: number) => `Found ${count} codes.`,
    none: "No codes found in this image. Try a sharper photo that shows the whole code.",
    unreadable: "This image couldn't be opened.",
    failed: "The reader couldn't be prepared. Try again.",
    kinds: { link: "Link", wifi: "Wi-Fi", contact: "Contact" },
    goesTo: "Goes to",
    open: "Open link",
    network: "Network",
    security: "Security",
    noPassword: "No password",
    password: "Password",
    hidden: "Hidden network",
    name: "Name",
    organization: "Company",
    phone: "Phone",
    email: "Email",
  },
};

type Texts = (typeof texts)[Lang];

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

function FieldCopy({ lang, label, value }: { lang: Lang; label: string; value: string }) {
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
      aria-label={`${copied ? ui[lang].copied : ui[lang].copy}: ${label}`}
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

function Fields({ lang, rows }: { lang: Lang; rows: Row[] }) {
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1">
      {rows.map((row, index) => (
        <div key={`${row.label}-${index}`} className="contents">
          <dt className="text-sm text-muted-foreground">{row.label}</dt>
          <dd className="py-1 font-medium break-words">{row.value}</dd>
          <div className="min-h-7">{row.copy && <FieldCopy lang={lang} label={row.label} value={row.value} />}</div>
        </div>
      ))}
    </dl>
  );
}

function Body({ lang, t, content }: { lang: Lang; t: Texts; content: Content }) {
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
              <span className="sr-only">{ui[lang].newTab}</span>
            </a>
            <CopyButton lang={lang} value={content.url} />
          </div>
        </div>
      );
    case "wifi":
      return (
        <div className="grid gap-2">
          <Fields
            lang={lang}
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
          lang={lang}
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
          <CopyButton lang={lang} value={content.text} />
        </div>
      );
  }
}

function Results({ lang, t, codes }: { lang: Lang; t: Texts; codes: Code[] }) {
  return (
    <div className="grid gap-4">
      {codes.length > 1 && <p className="text-sm text-muted-foreground">{t.count(codes.length)}</p>}
      <ul className="grid divide-y">
        {codes.map((code, index) => {
          const content = readContent(code.text);
          return (
            <li key={`${code.format}-${index}`} className="grid gap-3 py-5 first:pt-0 last:pb-0">
              <p className="text-[13px] text-muted-foreground">
                {content.kind === "text" ? code.format : `${code.format} · ${t.kinds[content.kind]}`}
              </p>
              <Body lang={lang} t={t} content={content} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function QrScanner({ lang }: { lang: Lang }) {
  const t = texts[lang];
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
            {ui[lang].retry}
          </Button>
        </div>
      );
    }
    if (!picked.codes) return <p className="text-muted-foreground">{t.searching}</p>;
    if (picked.codes.length === 0) return <p className="text-pretty text-muted-foreground">{t.none}</p>;
    return <Results lang={lang} t={t} codes={picked.codes} />;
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
          <Camera lang={lang} reader={reader.get} onFound={found} onImage={() => setChosen("image")} />
          <div ref={results} aria-live="polite" className="scroll-mt-6">
            {scanned ? (
              <Results lang={lang} t={t} codes={[scanned]} />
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
