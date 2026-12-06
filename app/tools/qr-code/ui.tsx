import { DownloadIcon, QrCodeIcon } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { Textarea } from "~/components/ui/textarea";
import { saveBlob } from "~/lib/download";
import type { Lang } from "~/lib/paths";
import { pixelSize, qrSvg, whatsappLink, wifiText, type Wifi, type WifiSecurity } from "./logic";

type Kind = "text" | "wifi" | "whatsapp";

const kinds: Kind[] = ["text", "wifi", "whatsapp"];

const texts = {
  es: {
    kinds: { text: "Enlace o texto", wifi: "Wifi", whatsapp: "WhatsApp" },
    text: "Enlace o texto",
    ssid: "Nombre de la red",
    password: "Contraseña",
    security: "Seguridad",
    open: "Sin contraseña",
    hidden: "Red oculta",
    phone: "Número con código de país",
    message: "Mensaje",
    optional: "opcional",
    color: "Color",
    background: "Fondo",
    empty: "Tu código aparecerá aquí",
    tooLong: "Es demasiado texto para un código QR",
    alt: "Código QR",
    download: "Descargar PNG",
  },
  pt: {
    kinds: { text: "Link ou texto", wifi: "Wi-Fi", whatsapp: "WhatsApp" },
    text: "Link ou texto",
    ssid: "Nome da rede",
    password: "Senha",
    security: "Segurança",
    open: "Sem senha",
    hidden: "Rede oculta",
    phone: "Número com código do país",
    message: "Mensagem",
    optional: "opcional",
    color: "Cor",
    background: "Fundo",
    empty: "Seu código aparece aqui",
    tooLong: "É texto demais para um QR Code",
    alt: "QR Code",
    download: "Baixar PNG",
  },
  en: {
    kinds: { text: "Link or text", wifi: "Wi-Fi", whatsapp: "WhatsApp" },
    text: "Link or text",
    ssid: "Network name",
    password: "Password",
    security: "Security",
    open: "No password",
    hidden: "Hidden network",
    phone: "Number with country code",
    message: "Message",
    optional: "optional",
    color: "Color",
    background: "Background",
    empty: "Your code will show up here",
    tooLong: "That is too much text for a QR code",
    alt: "QR code",
    download: "Download PNG",
  },
};

function contentFor(kind: Kind, text: string, wifi: Wifi, phone: string, message: string) {
  if (kind === "text") return text.trim();
  if (kind === "wifi") return wifi.ssid ? wifiText(wifi) : "";
  return phone.replace(/\D/g, "") ? whatsappLink(phone, message) : "";
}

async function renderPng(svg: string, size: number) {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = pixelSize(size);
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
}

async function downloadPng(svg: string, size: number) {
  const blob = await renderPng(svg, size);
  if (blob) saveBlob(blob, "qr.png");
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="size-7 cursor-pointer appearance-none rounded-md border border-input bg-card p-0.5 [&::-moz-color-swatch]:rounded-[3px] [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-[3px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
      />
      {label}
    </label>
  );
}

export default function QrCodeGenerator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const [kind, setKind] = useState<Kind>("text");
  const [text, setText] = useState("");
  const [wifi, setWifi] = useState<Wifi>({ ssid: "", password: "", security: "WPA", hidden: false });
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [color, setColor] = useState("#000000");
  const [background, setBackground] = useState("#ffffff");

  const content = contentFor(kind, text, wifi, phone, message);
  const code = useMemo(() => {
    if (!content) return { state: "empty" as const };
    try {
      return { state: "ready" as const, ...qrSvg(content, { color, background }) };
    } catch {
      return { state: "tooLong" as const };
    }
  }, [content, color, background]);
  const [png, setPng] = useState<{ svg: string; blob: Blob }>();
  const pngReady = code.state === "ready" && png?.svg === code.svg ? png.blob : undefined;

  useEffect(() => {
    if (code.state !== "ready") return;
    let current = true;
    const timer = window.setTimeout(() => {
      renderPng(code.svg, code.size).then(
        (blob) => {
          if (current && blob) setPng({ svg: code.svg, blob });
        },
        () => undefined,
      );
    }, 200);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [code]);

  return (
    <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_17rem] md:gap-12">
      <div className="grid content-start gap-8">
        <Tabs value={kind} onValueChange={(value) => setKind(kinds.find((option) => option === value) ?? "text")}>
          <TabsList variant="line" className="-ml-1.5">
            {kinds.map((value) => (
              <TabsTrigger key={value} value={value} className="px-2 text-[15px]">
                {t.kinds[value]}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="text" className="pt-5">
            <label htmlFor={`${id}-text`} className="sr-only">
              {t.text}
            </label>
            <Textarea
              id={`${id}-text`}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="https://"
              className="min-h-28"
            />
          </TabsContent>
          <TabsContent value="wifi" className="grid gap-5 pt-5">
            <div className="grid gap-2">
              <Label htmlFor={`${id}-ssid`}>{t.ssid}</Label>
              <Input
                id={`${id}-ssid`}
                value={wifi.ssid}
                onChange={(event) => setWifi({ ...wifi, ssid: event.target.value })}
                autoComplete="off"
              />
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor={`${id}-security`}>{t.security}</Label>
                <Select
                  value={wifi.security}
                  onValueChange={(value: WifiSecurity | null) => value && setWifi({ ...wifi, security: value })}
                >
                  <SelectTrigger id={`${id}-security`} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WPA">WPA / WPA2 / WPA3</SelectItem>
                    <SelectItem value="WEP">WEP</SelectItem>
                    <SelectItem value="nopass">{t.open}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-password`}>{t.password}</Label>
                <Input
                  id={`${id}-password`}
                  value={wifi.password}
                  onChange={(event) => setWifi({ ...wifi, password: event.target.value })}
                  disabled={wifi.security === "nopass"}
                  autoComplete="off"
                />
              </div>
            </div>
            <Label className="flex w-fit items-center gap-2 font-normal">
              <Checkbox checked={wifi.hidden} onCheckedChange={(hidden) => setWifi({ ...wifi, hidden: hidden === true })} />
              {t.hidden}
            </Label>
          </TabsContent>
          <TabsContent value="whatsapp" className="grid gap-5 pt-5">
            <div className="grid gap-2">
              <Label htmlFor={`${id}-phone`}>{t.phone}</Label>
              <Input
                id={`${id}-phone`}
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+51 987 654 321"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`${id}-message`}>
                {t.message} <span className="font-normal text-muted-foreground">({t.optional})</span>
              </Label>
              <Textarea id={`${id}-message`} value={message} onChange={(event) => setMessage(event.target.value)} />
            </div>
          </TabsContent>
        </Tabs>
        <div className="flex flex-wrap gap-6">
          <ColorField label={t.color} value={color} onChange={setColor} />
          <ColorField label={t.background} value={background} onChange={setBackground} />
        </div>
      </div>
      <div className="grid content-start gap-3 md:sticky md:top-6">
        <div className="grid aspect-square place-items-center overflow-hidden rounded-xl border bg-card">
          {code.state === "ready" ? (
            <img
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(code.svg)}`}
              alt={t.alt}
              className="size-full"
            />
          ) : (
            <div className="grid justify-items-center gap-3 px-6 text-center text-sm text-muted-foreground">
              <QrCodeIcon className="size-8 stroke-[1.5]" />
              <p>{code.state === "empty" ? t.empty : t.tooLong}</p>
            </div>
          )}
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Button
            disabled={code.state !== "ready"}
            onClick={() => (code.state === "ready" ? downloadPng(code.svg, code.size) : undefined)}
          >
            <DownloadIcon />
            {t.download}
          </Button>
          <Button
            variant="outline"
            disabled={code.state !== "ready"}
            onClick={() =>
              code.state === "ready" && saveBlob(new Blob([code.svg], { type: "image/svg+xml" }), "qr.svg")
            }
          >
            SVG
          </Button>
        </div>
      </div>
      {pngReady && (
        <div className="md:col-span-2">
          <ContinueWith files={() => [new File([pngReady], "qr.png", { type: "image/png" })]} />
        </div>
      )}
    </div>
  );
}
