import { cn } from "cn";
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, GlobeIcon, ImageIcon, LoaderCircleIcon, MonitorIcon, SmartphoneIcon, XIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import type { Messages } from "~/i18n/es";
import { useMessages } from "~/i18n/context";
import { takeText } from "~/lib/handoff";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { type SerpFit, type SerpPart, serpFit, serpRules } from "~/lib/serp";
import {
  absoluteUrl,
  breadcrumbOf,
  emptyInput,
  type Imported,
  importTarget,
  readImport,
  type Robots,
  robotsOptions,
  type SeoInput,
  type TwitterCard,
  buildSeoHeadHtml,
} from "./logic";

type Texts = Messages["tools"]["seo-preview"]["ui"];

type Network = "whatsapp" | "x" | "linkedin";

type Problem = Extract<Imported, { problem: unknown }>;

type Card = { title: ReactNode; description: ReactNode; host: ReactNode; link: ReactNode; image: string | null; remote: boolean; texts: Texts };

const networks: Network[] = ["whatsapp", "x", "linkedin"];

function Muted({ children }: { children: ReactNode }) {
  return <span className="text-zinc-400">{children}</span>;
}

function statusColor(fit: SerpFit) {
  if (fit.status === "good") return "text-success";
  if (fit.status === "long") return "text-destructive";
  return "text-muted-foreground";
}

function CardImage({ image, remote, texts, compact = false, className }: { image: string | null; remote: boolean; texts: Texts; compact?: boolean; className?: string }) {
  return (
    <div className={cn("grid place-items-center overflow-hidden bg-zinc-100 text-zinc-500", className)}>
      {image ? (
        <img src={image} alt="" className="size-full object-cover" />
      ) : (
        <span className="grid justify-items-center gap-1 px-3 text-center text-xs">
          <ImageIcon className="size-5 opacity-60" />
          {!compact && (remote ? texts.imageElsewhere : texts.noImage)}
        </span>
      )}
    </div>
  );
}

function WhatsAppCard({ title, description, host, link, image, remote, texts }: Card) {
  return (
    <div className="rounded-xl bg-[#efeae2] p-4">
      <div className="ml-auto w-full max-w-[330px] rounded-lg bg-[#d9fdd3] p-1 text-[#111b21] shadow-xs">
        <div className="overflow-hidden rounded-md bg-[#d1f4cc]">
          {(image || remote) && <CardImage image={image} remote={remote} texts={texts} className="aspect-[1.91/1]" />}
          <div className="grid gap-0.5 px-2.5 py-2">
            <p className="line-clamp-2 text-[14px] leading-snug font-semibold">{title}</p>
            <p className="line-clamp-2 text-[13px] leading-snug text-[#667781]">{description}</p>
            <p className="truncate text-[12px] text-[#667781]">{host}</p>
          </div>
        </div>
        <p className="px-1.5 pt-1.5 pb-0.5 text-[14px] break-all text-[#027eb5] underline">{link}</p>
      </div>
    </div>
  );
}

function XCard({ title, description, host, image, remote, texts, card }: Card & { card: TwitterCard }) {
  if (card === "summary") {
    return (
      <div className="rounded-xl border bg-white p-4 text-[#0f1419]">
        <div className="flex max-w-[506px] overflow-hidden rounded-2xl border border-[#cfd9de]">
          <CardImage image={image} remote={remote} texts={texts} compact className="aspect-square w-[108px] shrink-0 border-r border-[#cfd9de] sm:w-[130px]" />
          <div className="grid min-w-0 content-center gap-0.5 px-3 py-2 text-[15px] leading-snug">
            <p className="truncate text-[#536471]">{host}</p>
            <p className="truncate">{title}</p>
            <p className="line-clamp-2 text-[#536471]">{description}</p>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-xl border bg-white p-4 text-[#0f1419]">
      <div className="max-w-[506px]">
        <div className="relative overflow-hidden rounded-2xl border border-[#cfd9de]">
          <CardImage image={image} remote={remote} texts={texts} className="aspect-[2/1]" />
          <span className="absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] truncate rounded bg-black/70 px-1.5 py-0.5 text-[13px] text-white">{title}</span>
        </div>
        <p className="mt-1 truncate text-[13px] text-[#536471]">
          {texts.from} {host}
        </p>
      </div>
    </div>
  );
}

function LinkedInCard({ title, host, image, remote, texts }: Card) {
  return (
    <div className="rounded-xl border bg-white p-4 text-black/90">
      <div className="max-w-[552px] overflow-hidden rounded-lg border border-[#e0dfdc]">
        <CardImage image={image} remote={remote} texts={texts} className="aspect-[1.91/1]" />
        <div className="grid gap-0.5 bg-[#eef3f8] px-3 py-2">
          <p className="line-clamp-2 text-[14px] leading-snug font-semibold">{title}</p>
          <p className="truncate text-[12px] text-black/60">{host}</p>
        </div>
      </div>
    </div>
  );
}

function SerpPreview({ device, form, texts }: { device: "desktop" | "mobile"; form: SeoInput; texts: Texts }) {
  const crumb = breadcrumbOf(form.url);
  const title = serpFit("title", form.title);
  const description = serpFit("description", form.description);
  const desktop = device === "desktop";
  return (
    <div className="overflow-x-auto rounded-xl border bg-white text-zinc-900 shadow-xs">
      <div className={cn("p-4", desktop ? "w-[632px]" : "w-full max-w-[390px]")} style={{ fontFamily: "Arial, Helvetica, sans-serif" }}>
        <div className="flex items-center gap-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-full border border-zinc-200 bg-zinc-50 text-zinc-600">
            <GlobeIcon className="size-3.5" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm text-[#202124]">{form.siteName.trim() || crumb?.host || <Muted>{texts.siteNamePlaceholder}</Muted>}</p>
            <p className="truncate text-xs text-[#4d5156]">{crumb?.trail ?? <Muted>{texts.urlPlaceholder}</Muted>}</p>
          </div>
        </div>
        {desktop ? (
          <>
            <p className="mt-2 overflow-hidden text-[20px] leading-[26px] whitespace-nowrap text-[#1a0dab]">{title.shown || <Muted>{texts.titlePlaceholder}</Muted>}</p>
            <p className="mt-1 text-[14px] leading-[22px] text-[#4d5156]">{description.shown || <Muted>{texts.descPlaceholder}</Muted>}</p>
          </>
        ) : (
          <>
            <p className="mt-2 line-clamp-2 text-[18px] leading-snug text-[#1a0dab]">{title.text || <Muted>{texts.titlePlaceholder}</Muted>}</p>
            <p className="mt-1 line-clamp-2 text-[14px] leading-relaxed text-[#4d5156]">{description.text || <Muted>{texts.descPlaceholder}</Muted>}</p>
          </>
        )}
      </div>
    </div>
  );
}

function FitValue({ fit, part, locale }: { fit: SerpFit; part: SerpPart; locale: string }) {
  return (
    <span className={cn("text-xs tabular-nums", statusColor(fit))}>
      {formatNumber(fit.chars, locale)} · {formatNumber(fit.pixels, locale)}/{formatNumber(serpRules[part].pixels, locale)} px
    </span>
  );
}

export default function SeoPreview({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["seo-preview"];
  const t = texts.ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const imgInput = useRef<HTMLInputElement>(null);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [network, setNetwork] = useState<Network>("whatsapp");
  const [localImage, setLocalImage] = useState<File | null>(null);
  const localImageUrl = useObjectUrl(localImage);
  const [importing, setImporting] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [form, setForm] = useState<SeoInput>(emptyInput);

  const titleFit = useMemo(() => serpFit("title", form.title), [form.title]);
  const descFit = useMemo(() => serpFit("description", form.description), [form.description]);
  const html = useMemo(() => buildSeoHeadHtml(form), [form]);
  const crumb = breadcrumbOf(form.url);
  const pageUrl = absoluteUrl(form.url);
  const imageUrl = absoluteUrl(form.imageUrl);
  const urlInvalid = form.url.trim() !== "" && !pageUrl;
  const imageInvalid = form.imageUrl.trim() !== "" && !imageUrl;

  function update<Key extends keyof SeoInput>(key: Key, value: SeoInput[Key]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  async function importFromUrl(address = form.url) {
    const target = importTarget(address);
    if ("problem" in target) {
      setProblem(target);
      return;
    }
    setImporting(true);
    setProblem(null);
    try {
      const response = await fetch(`/api/inspect?url=${encodeURIComponent(target.href)}`);
      const body: unknown = await response.json().catch(() => null);
      const result = readImport(response.status, body);
      if ("problem" in result) {
        setProblem(result);
      } else {
        setForm(result.input);
        setLocalImage(null);
      }
    } catch {
      setProblem({ problem: navigator.onLine ? "unavailable" : "offline" });
    } finally {
      setImporting(false);
    }
  }

  useEffect(() => {
    const handed = takeText();
    if (!handed) return;
    update("url", handed);
    void importFromUrl(handed);
  }, []);

  const card: Card = {
    title: titleFit.text || <Muted>{t.titlePlaceholder}</Muted>,
    description: descFit.text || <Muted>{t.descPlaceholder}</Muted>,
    host: crumb?.host ?? <Muted>{t.hostPlaceholder}</Muted>,
    link: pageUrl ?? <Muted>{t.urlPlaceholder}</Muted>,
    image: localImageUrl,
    remote: !localImageUrl && imageUrl !== null,
    texts: t,
  };

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-5">
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{t.serpHeading}</h2>
            <SegmentedControl
              aria-label={t.serpHeading}
              value={device}
              onValueChange={setDevice}
              options={[
                {
                  value: "desktop",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <MonitorIcon className="size-3.5" />
                      {t.desktop}
                    </span>
                  ),
                },
                {
                  value: "mobile",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <SmartphoneIcon className="size-3.5" />
                      {t.mobile}
                    </span>
                  ),
                },
              ]}
            />
          </div>
          <SerpPreview device={device} form={form} texts={t} />
          <p className="text-xs text-pretty text-muted-foreground">{t.serpNote}</p>
        </div>

        <div className="grid gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{t.socialHeading}</h2>
            <SegmentedControl aria-label={t.socialHeading} value={network} onValueChange={setNetwork} options={networks.map((value) => ({ value, label: t.networks[value] }))} />
          </div>
          {network === "whatsapp" && <WhatsAppCard {...card} />}
          {network === "x" && <XCard {...card} card={form.twitterCard} />}
          {network === "linkedin" && <LinkedInCard {...card} />}
          <p className="text-xs text-pretty text-muted-foreground">{card.remote ? `${t.remoteImage} ${t.socialNote}` : t.socialNote}</p>
        </div>

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{t.htmlHeading}</h2>
            <CopyButton value={html} size="sm" />
          </div>
          <CodeView code={html} language="html" lineNumbers className="max-h-(--stage-h)" />
        </div>
      </Canvas>

      <Panel aria-label={texts.name} className="@2xl/main:pt-2.5">
        <PanelGroup label={<label htmlFor={`${id}-title`}>{t.titleLabel}</label>} value={<FitValue fit={titleFit} part="title" locale={locale} />}>
          <Input id={`${id}-title`} value={form.title} placeholder={t.titlePlaceholder} onChange={(event) => update("title", event.target.value)} aria-describedby={`${id}-title-hint`} />
          <p id={`${id}-title-hint`} className="text-xs text-pretty text-muted-foreground">
            {t.hints.title[titleFit.status]}
          </p>
        </PanelGroup>

        <PanelGroup label={<label htmlFor={`${id}-desc`}>{t.descLabel}</label>} value={<FitValue fit={descFit} part="description" locale={locale} />}>
          <Textarea
            id={`${id}-desc`}
            rows={3}
            value={form.description}
            placeholder={t.descPlaceholder}
            onChange={(event) => update("description", event.target.value)}
            aria-describedby={`${id}-desc-hint`}
            className="min-h-20 text-sm"
          />
          <p id={`${id}-desc-hint`} className="text-xs text-pretty text-muted-foreground">
            {t.hints.description[descFit.status]}
          </p>
        </PanelGroup>

        <PanelGroup label={<label htmlFor={`${id}-url`}>{t.urlLabel}</label>}>
          <div className="flex gap-1.5">
            <Input
              id={`${id}-url`}
              value={form.url}
              placeholder={t.urlPlaceholder}
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={urlInvalid || undefined}
              aria-describedby={`${id}-url-hint`}
              onChange={(event) => {
                update("url", event.target.value);
                setProblem(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !importing) void importFromUrl();
              }}
              className="min-w-0 flex-1"
            />
            <Button variant="outline" size="sm" className="h-10" disabled={importing || !form.url.trim()} onClick={() => void importFromUrl()}>
              {importing ? <LoaderCircleIcon className="size-3.5 animate-spin" /> : <DownloadIcon className="size-3.5" />}
              {t.importUrl}
            </Button>
          </div>
          <p id={`${id}-url-hint`} aria-live="polite" className={cn("text-xs text-pretty", problem || urlInvalid ? "text-destructive" : "text-muted-foreground")}>
            {problem ? (problem.problem === "refused" ? t.importRefused(problem.status ?? 0) : t.importProblems[problem.problem]) : urlInvalid ? t.urlInvalid : t.importHint}
          </p>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-site`} className="text-xs font-normal text-muted-foreground">
              {t.siteNameLabel}
            </Label>
            <Input id={`${id}-site`} value={form.siteName} placeholder={t.siteNamePlaceholder} onChange={(event) => update("siteName", event.target.value)} />
          </div>
        </PanelGroup>

        <PanelGroup label={<label htmlFor={`${id}-image`}>{t.imageLabel}</label>}>
          <Input
            id={`${id}-image`}
            value={form.imageUrl}
            placeholder={t.imagePlaceholder}
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            aria-invalid={imageInvalid || undefined}
            aria-describedby={`${id}-image-hint`}
            onChange={(event) => update("imageUrl", event.target.value)}
          />
          <p id={`${id}-image-hint`} className={cn("text-xs text-pretty", imageInvalid ? "text-destructive" : "text-muted-foreground")}>
            {imageInvalid ? t.imageInvalid : t.imageHint}
          </p>
          <input
            ref={imgInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              event.target.value = "";
              if (file) setLocalImage(file);
            }}
          />
          <div className="flex flex-wrap gap-1.5">
            <Button variant="outline" size="sm" onClick={() => imgInput.current?.click()}>
              <ImageIcon />
              {t.pickLocalImage}
            </Button>
            {localImage && (
              <Button variant="ghost" size="sm" onClick={() => setLocalImage(null)}>
                <XIcon />
                {t.removeLocalImage}
              </Button>
            )}
          </div>
        </PanelGroup>

        <PanelGroup label={<span id={`${id}-card`}>{t.cardLabel}</span>}>
          <SegmentedControl
            aria-labelledby={`${id}-card`}
            value={form.twitterCard}
            onValueChange={(twitterCard) => update("twitterCard", twitterCard)}
            options={(["summary_large_image", "summary"] as const).map((value) => ({ value, label: t.cards[value] }))}
          />
        </PanelGroup>

        <PanelGroup label={<label htmlFor={`${id}-robots`}>{t.robotsLabel}</label>}>
          <Select
            items={robotsOptions.map((value) => ({ value, label: t.robots[value] }))}
            value={form.robots}
            onValueChange={(next: Robots | null) => next && update("robots", next)}
          >
            <SelectTrigger id={`${id}-robots`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {robotsOptions.map((value) => (
                <SelectItem key={value} value={value}>
                  {t.robots[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PanelGroup>

        <PanelResult>
          <CopyButton value={html} label={t.copyHtml} />
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
