import { cn } from "cn";
import { type ComponentProps, type ReactNode, useEffect, useId, useState } from "react";
import { DownloadIcon, PlusIcon, RotateCcwIcon, Trash2Icon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { ProfileSync, useProfileStart } from "~/components/profile-sync";
import { SavedNote } from "~/components/saved-note";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import type { Lang } from "~/lib/paths";
import { openPdf, renderPage } from "~/lib/pdf";
import { pdfBlob } from "~/lib/pdf-edit";
import { useLostCharacters } from "~/lib/printable";
import { type Profile, useProfile } from "~/lib/profile";
import { storedValue } from "~/lib/stored";
import {
  accents,
  blankEducation,
  blankExperience,
  type CvData,
  type CvEducation,
  type CvExperience,
  type CvLabels,
  type CvStyle,
  cvFileName,
  cvStyles,
  cvTexts,
  emptyCv,
  generateCvPdf,
  isBlankCv,
  readCv,
} from "./logic";

type Texts = Messages["tools"]["cv-builder"]["ui"];

const draft = storedValue("frikit:cv-builder", readCv, emptyCv);
const sheet = { width: "min(100%, var(--stage-h) * 595.28 / 841.89)", aspectRatio: "595.28 / 841.89" };

function change(next: Partial<CvData>) {
  draft.update((current) => ({ ...current, ...next }));
}

function fromProfile(cv: CvData, profile: Profile) {
  return {
    fullName: profile.name || cv.fullName,
    email: profile.email || cv.email,
    phone: profile.phone || cv.phone,
    website: profile.website || cv.website,
  };
}

function takeProfile(profile: Profile) {
  change(fromProfile(draft.get(), profile));
}

function changeJob(id: string, next: Partial<CvExperience>) {
  draft.update((current) => ({ ...current, experience: current.experience.map((item) => (item.id === id ? { ...item, ...next } : item)) }));
}

function changeStudy(id: string, next: Partial<CvEducation>) {
  draft.update((current) => ({ ...current, education: current.education.map((item) => (item.id === id ? { ...item, ...next } : item)) }));
}

function labelsOf(t: Texts): CvLabels {
  return { title: t.title, ...t.sections };
}

function usePreview(cv: CvData, t: Texts, lang: Lang) {
  const [pages, setPages] = useState<string[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void render().catch(() => undefined);
    }, 250);

    async function render() {
      const document = await openPdf(await generateCvPdf(cv, labelsOf(t), lang));
      const urls: string[] = [];
      try {
        for (let number = 1; number <= document.numPages && !cancelled; number += 1) {
          const canvas = await renderPage(document, number, { width: 1500 });
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
          canvas.width = 0;
          canvas.height = 0;
          if (blob) urls.push(URL.createObjectURL(blob));
        }
      } finally {
        void document.loadingTask.destroy();
      }
      if (cancelled) urls.forEach((url) => URL.revokeObjectURL(url));
      else setPages(urls);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cv, t, lang]);

  useEffect(() => () => pages?.forEach((url) => URL.revokeObjectURL(url)), [pages]);

  return pages;
}

export default function CvBuilder({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["cv-builder"];
  const t = texts.ui;
  const cv = draft.use();
  const pages = usePreview(cv, t, lang);
  const blank = isBlankCv(cv);
  useProfileStart(() => isBlankCv(draft.get()), takeProfile);
  const named = cv.fullName.trim() !== "";
  const lost = useLostCharacters(cvTexts(cv).join("\n"));
  const [exporting, setExporting] = useState(false);

  async function download() {
    setExporting(true);
    try {
      const name = cvFileName(cv.fullName, t.filePrefix);
      saveBlob(new File([pdfBlob(await generateCvPdf(cv, labelsOf(t), lang))], name, { type: "application/pdf" }), name);
    } finally {
      setExporting(false);
    }
  }

  return (
    <Workspace>
      <Canvas aria-label={t.preview}>
        <CanvasBar title={t.preview} meta={pages ? t.pages(pages.length) : undefined} />
        <div className="-m-1 grid justify-items-center gap-4 p-1 @2xl/main:sticky @2xl/main:top-2 @2xl/main:max-h-[calc(100dvh-1rem)] @2xl/main:overflow-y-auto">
          {pages ? (
            pages.map((url, index) => (
              <div key={index} className="relative" style={sheet}>
                <img
                  src={url}
                  alt={t.pageAlt(index + 1, pages.length)}
                  className="block size-full rounded-xs bg-white shadow-[0_1px_3px_oklch(0_0_0/12%)]"
                />
                {blank && index === 0 && (
                  <p className="absolute inset-x-6 top-1/3 text-center text-sm text-pretty text-zinc-500">{t.emptyPreview}</p>
                )}
              </div>
            ))
          ) : (
            <div className="animate-pulse rounded-xs bg-muted" style={sheet} />
          )}
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <LookGroup cv={cv} t={t} />
        <PersonalGroup cv={cv} t={t} />
        <ExperienceGroup items={cv.experience} t={t} />
        <EducationGroup items={cv.education} t={t} />
        <ListsGroup cv={cv} t={t} />

        <PanelResult>
          <MainButton size="lg" className="w-full" disabled={!named || exporting} onClick={() => void download()}>
            <DownloadIcon />
            {t.downloadPdf}
          </MainButton>
          {!named && <p className="text-xs text-pretty text-muted-foreground">{t.nameNeeded}</p>}
          {lost.length > 0 && <p className="text-xs text-pretty text-muted-foreground">{t.lost(lost.join(" "))}</p>}
          <StartOver blank={blank} t={t} />
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function Field({ id, label, className, children }: { id: string; label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("grid min-w-0 gap-1", className)}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

function TextField({ id, label, className, ...props }: { id: string; label: string; className?: string } & Omit<ComponentProps<typeof Input>, "id" | "className">) {
  return (
    <Field id={id} label={label} className={className}>
      <Input id={id} className="h-9 min-w-0" {...props} />
    </Field>
  );
}

function LookGroup({ cv, t }: { cv: CvData; t: Texts }) {
  const id = useId();
  return (
    <PanelGroup label={t.styleLabel} labelId={`${id}-style`}>
      <SegmentedControl
        aria-labelledby={`${id}-style`}
        value={cv.style}
        onValueChange={(style: CvStyle) => change({ style })}
        options={cvStyles.map((style) => ({ value: style, label: t.styles[style] }))}
      />
      {cv.style !== "classic" && (
        <div role="group" aria-label={t.colorLabel} className="flex items-center gap-2 pt-1">
          {accents.map((accent) => (
            <button
              key={accent.name}
              type="button"
              aria-label={t.colors[accent.name]}
              aria-pressed={cv.accent === accent.name}
              title={t.colors[accent.name]}
              onClick={() => change({ accent: accent.name })}
              className="size-6 rounded-full border-2 outline-offset-2 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-ring"
              style={{ background: accent.hex, borderColor: cv.accent === accent.name ? "var(--foreground)" : "transparent" }}
            />
          ))}
        </div>
      )}
    </PanelGroup>
  );
}

function PersonalGroup({ cv, t }: { cv: CvData; t: Texts }) {
  const id = useId();
  const profile = useProfile();
  const next = fromProfile(cv, profile);
  const usable = next.fullName !== cv.fullName || next.email !== cv.email || next.phone !== cv.phone || next.website !== cv.website;
  return (
    <PanelGroup
      label={t.personalHeading}
      value={<ProfileSync found={{ name: cv.fullName, email: cv.email, phone: cv.phone, website: cv.website }} usable={usable} onUse={takeProfile} />}
    >
      <TextField id={`${id}-name`} label={t.name} autoComplete="name" value={cv.fullName} onChange={(event) => change({ fullName: event.target.value })} />
      <TextField
        id={`${id}-headline`}
        label={t.headline}
        autoComplete="organization-title"
        value={cv.headline}
        onChange={(event) => change({ headline: event.target.value })}
      />
      <div className="grid grid-cols-2 gap-2">
        <TextField
          id={`${id}-email`}
          label={t.email}
          type="email"
          autoComplete="email"
          placeholder={t.emailPlaceholder}
          value={cv.email}
          onChange={(event) => change({ email: event.target.value })}
        />
        <TextField
          id={`${id}-phone`}
          label={t.phone}
          type="tel"
          autoComplete="tel"
          placeholder={t.phonePlaceholder}
          value={cv.phone}
          onChange={(event) => change({ phone: event.target.value })}
        />
        <TextField
          id={`${id}-location`}
          label={t.location}
          placeholder={t.locationPlaceholder}
          value={cv.location}
          onChange={(event) => change({ location: event.target.value })}
        />
        <TextField
          id={`${id}-website`}
          label={t.website}
          inputMode="url"
          autoComplete="url"
          placeholder={t.websitePlaceholder}
          value={cv.website}
          onChange={(event) => change({ website: event.target.value })}
        />
      </div>
      <Field id={`${id}-summary`} label={t.sections.summary}>
        <Textarea
          id={`${id}-summary`}
          rows={3}
          placeholder={t.summaryPlaceholder}
          value={cv.summary}
          onChange={(event) => change({ summary: event.target.value })}
          className="min-h-20"
        />
      </Field>
    </PanelGroup>
  );
}

function ExperienceGroup({ items, t }: { items: CvExperience[]; t: Texts }) {
  const id = useId();
  return (
    <PanelGroup label={t.sections.experience}>
      {items.map((item, index) => (
        <div key={item.id} className="grid gap-2 rounded-lg border bg-card/60 p-2.5">
          <div className="flex items-end gap-1.5">
            <TextField
              id={`${id}-${item.id}-role`}
              label={t.role}
              className="flex-1"
              value={item.role}
              onChange={(event) => changeJob(item.id, { role: event.target.value })}
            />
            {items.length > 1 && (
              <Button
                variant="ghost"
                size="icon-sm"
                className="mb-1"
                aria-label={t.removeExperience(index + 1)}
                onClick={() => draft.update((current) => ({ ...current, experience: current.experience.filter((entry) => entry.id !== item.id) }))}
              >
                <Trash2Icon />
              </Button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <TextField
              id={`${id}-${item.id}-company`}
              label={t.company}
              value={item.company}
              onChange={(event) => changeJob(item.id, { company: event.target.value })}
            />
            <TextField
              id={`${id}-${item.id}-period`}
              label={t.period}
              placeholder={t.jobPeriodPlaceholder}
              value={item.period}
              onChange={(event) => changeJob(item.id, { period: event.target.value })}
            />
          </div>
          <Field id={`${id}-${item.id}-highlights`} label={t.highlights}>
            <Textarea
              id={`${id}-${item.id}-highlights`}
              rows={3}
              placeholder={t.highlightsPlaceholder}
              value={item.highlights}
              onChange={(event) => changeJob(item.id, { highlights: event.target.value })}
              className="min-h-20"
            />
          </Field>
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        onClick={() => draft.update((current) => ({ ...current, experience: [...current.experience, blankExperience(crypto.randomUUID())] }))}
      >
        <PlusIcon />
        {t.addExperience}
      </Button>
    </PanelGroup>
  );
}

function EducationGroup({ items, t }: { items: CvEducation[]; t: Texts }) {
  const id = useId();
  return (
    <PanelGroup label={t.sections.education}>
      {items.map((item, index) => (
        <div key={item.id} className="grid gap-2 rounded-lg border bg-card/60 p-2.5">
          <div className="flex items-end gap-1.5">
            <TextField
              id={`${id}-${item.id}-degree`}
              label={t.degree}
              className="flex-1"
              value={item.degree}
              onChange={(event) => changeStudy(item.id, { degree: event.target.value })}
            />
            {items.length > 1 && (
              <Button
                variant="ghost"
                size="icon-sm"
                className="mb-1"
                aria-label={t.removeEducation(index + 1)}
                onClick={() => draft.update((current) => ({ ...current, education: current.education.filter((entry) => entry.id !== item.id) }))}
              >
                <Trash2Icon />
              </Button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <TextField
              id={`${id}-${item.id}-school`}
              label={t.school}
              value={item.school}
              onChange={(event) => changeStudy(item.id, { school: event.target.value })}
            />
            <TextField
              id={`${id}-${item.id}-period`}
              label={t.period}
              placeholder={t.studyPeriodPlaceholder}
              value={item.period}
              onChange={(event) => changeStudy(item.id, { period: event.target.value })}
            />
          </div>
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        onClick={() => draft.update((current) => ({ ...current, education: [...current.education, blankEducation(crypto.randomUUID())] }))}
      >
        <PlusIcon />
        {t.addEducation}
      </Button>
    </PanelGroup>
  );
}

function ListsGroup({ cv, t }: { cv: CvData; t: Texts }) {
  const id = useId();
  return (
    <PanelGroup label={t.listsHeading}>
      <TextField
        id={`${id}-skills`}
        label={t.sections.skills}
        placeholder={t.skillsPlaceholder}
        value={cv.skills}
        onChange={(event) => change({ skills: event.target.value })}
      />
      <TextField
        id={`${id}-languages`}
        label={t.sections.languages}
        placeholder={t.languagesPlaceholder}
        value={cv.languages}
        onChange={(event) => change({ languages: event.target.value })}
      />
    </PanelGroup>
  );
}

function StartOver({ blank, t }: { blank: boolean; t: Texts }) {
  const [asking, setAsking] = useState(false);

  if (asking && !blank) {
    return (
      <div className="grid gap-2.5 rounded-lg border p-3">
        <p className="text-sm text-pretty">{t.startOverQuestion}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              draft.clear();
              setAsking(false);
            }}
          >
            {t.confirmStartOver}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAsking(false)}>
            {t.keep}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid justify-items-start gap-1.5">
      <SavedNote saved={t.savedHere} unsaved={t.notSaved} manage={t.manage} />
      <Button variant="ghost" size="sm" className="-ml-2" disabled={blank} onClick={() => setAsking(true)}>
        <RotateCcwIcon />
        {t.startOver}
      </Button>
    </div>
  );
}
