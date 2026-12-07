import { useState } from "react";
import { DownloadIcon, PlusIcon, Trash2Icon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import type { Lang } from "~/lib/paths";
import { type CvData, type CvStyle, generateCvPdf } from "./logic";

const ACCENTS = ["#1f2937", "#1d4ed8", "#0f766e", "#9a3412", "#6d28d9"];

export default function CvBuilder({ lang: _lang }: { lang: Lang }) {
  const texts = useMessages().tools["cv-builder"];
  const t = texts.ui;
  const [exporting, setExporting] = useState(false);

  const [cv, setCv] = useState<CvData>(() => ({
    style: "modern",
    accentHex: "#1d4ed8",
    fullName: t.sample.name,
    headline: t.sample.headline,
    email: "nombre@ejemplo.com",
    phone: "+51 999 123 456",
    location: t.sample.location,
    website: "linkedin.com/in/tu-perfil",
    summary: t.sample.summary,
    skills: t.sample.skills,
    languages: t.sample.languages,
    experience: [
      {
        id: "exp-1",
        role: t.sample.expRole,
        company: t.sample.expCompany,
        period: "2023 – Actualidad",
        highlights: t.sample.expHighlights,
      },
    ],
    education: [
      {
        id: "edu-1",
        degree: t.sample.eduDegree,
        school: t.sample.eduSchool,
        period: "2018 – 2022",
      },
    ],
  }));

  async function downloadPdf() {
    setExporting(true);
    try {
      const bytes = await generateCvPdf(cv, t.sections);
      const slug = (cv.fullName || "cv").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "cv";
      saveBlob(new Blob([bytes.slice()], { type: "application/pdf" }), `cv-${slug}.pdf`);
    } finally {
      setExporting(false);
    }
  }

  const contact = [cv.email, cv.phone, cv.location, cv.website].filter((s) => s.trim());

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-4">
        {/* Live A4 Sheet Preview */}
        <article
          className="mx-auto w-full max-w-[740px] rounded-xl border bg-white p-8 text-zinc-900 shadow-sm sm:p-10"
          style={{
            fontFamily: cv.style === "classic" ? 'Georgia, "Times New Roman", serif' : "system-ui, -apple-system, sans-serif",
            borderTop: cv.style === "executive" ? `8px solid ${cv.accentHex}` : undefined,
          }}
        >
          <header className="pb-4" style={{ borderBottom: `${cv.style === "modern" ? 2 : 1}px solid ${cv.style === "classic" ? "#d4d4d8" : cv.accentHex}` }}>
            <h2
              className="text-2xl font-bold tracking-tight"
              style={{ color: cv.style === "classic" ? "#18181b" : cv.accentHex }}
            >
              {cv.fullName || t.sample.name}
            </h2>
            {cv.headline && <p className="mt-0.5 text-sm text-zinc-600">{cv.headline}</p>}
            {contact.length > 0 && <p className="mt-2 text-xs text-zinc-500">{contact.join("  ·  ")}</p>}
          </header>

          {cv.summary.trim() && (
            <section className="mt-5">
              <h3 className="border-b border-zinc-200 pb-1 text-xs font-bold tracking-wider uppercase" style={{ color: cv.style === "classic" ? "#18181b" : cv.accentHex }}>
                {t.sections.summary}
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-zinc-800">{cv.summary}</p>
            </section>
          )}

          {cv.experience.some((e) => e.role.trim() || e.company.trim()) && (
            <section className="mt-5">
              <h3 className="border-b border-zinc-200 pb-1 text-xs font-bold tracking-wider uppercase" style={{ color: cv.style === "classic" ? "#18181b" : cv.accentHex }}>
                {t.sections.experience}
              </h3>
              <div className="mt-2.5 grid gap-3.5">
                {cv.experience.map((exp) => (
                  <div key={exp.id}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-zinc-900">{exp.role}</span>
                      <span className="text-xs text-zinc-500">{exp.period}</span>
                    </div>
                    {exp.company && <p className="text-xs text-zinc-600">{exp.company}</p>}
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[12.5px] leading-relaxed text-zinc-800">
                      {exp.highlights
                        .split(/\r?\n/)
                        .map((l) => l.replace(/^[-•*]\s*/, "").trim())
                        .filter(Boolean)
                        .map((bullet, idx) => (
                          <li key={`b-${idx}`}>{bullet}</li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {cv.education.some((e) => e.degree.trim() || e.school.trim()) && (
            <section className="mt-5">
              <h3 className="border-b border-zinc-200 pb-1 text-xs font-bold tracking-wider uppercase" style={{ color: cv.style === "classic" ? "#18181b" : cv.accentHex }}>
                {t.sections.education}
              </h3>
              <div className="mt-2 grid gap-2">
                {cv.education.map((edu) => (
                  <div key={edu.id} className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-zinc-900">{edu.degree}</p>
                      <p className="text-xs text-zinc-600">{edu.school}</p>
                    </div>
                    <span className="text-xs text-zinc-500">{edu.period}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {cv.skills.trim() && (
            <section className="mt-5">
              <h3 className="border-b border-zinc-200 pb-1 text-xs font-bold tracking-wider uppercase" style={{ color: cv.style === "classic" ? "#18181b" : cv.accentHex }}>
                {t.sections.skills}
              </h3>
              <p className="mt-2 text-[12.5px] text-zinc-800">
                {cv.skills
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .join("  ·  ")}
              </p>
            </section>
          )}

          {cv.languages.trim() && (
            <section className="mt-5">
              <h3 className="border-b border-zinc-200 pb-1 text-xs font-bold tracking-wider uppercase" style={{ color: cv.style === "classic" ? "#18181b" : cv.accentHex }}>
                {t.sections.languages}
              </h3>
              <p className="mt-2 text-[12.5px] text-zinc-800">
                {cv.languages
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean)
                  .join("  ·  ")}
              </p>
            </section>
          )}
        </article>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.styleLabel}>
          <SegmentedControl
            aria-label={t.styleLabel}
            value={cv.style}
            onValueChange={(style: CvStyle) => setCv((p) => ({ ...p, style }))}
            options={[
              { value: "classic", label: t.styles.classic },
              { value: "modern", label: t.styles.modern },
              { value: "executive", label: t.styles.executive },
            ]}
          />
          <div className="flex items-center gap-2 pt-1">
            {ACCENTS.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={hex}
                onClick={() => setCv((p) => ({ ...p, accentHex: hex }))}
                className="size-6 rounded-full border-2 transition-transform hover:scale-110"
                style={{ background: hex, borderColor: cv.accentHex === hex ? "var(--foreground)" : "transparent" }}
              />
            ))}
          </div>
        </PanelGroup>

        <PanelGroup label={t.contactHeading}>
          <div className="grid gap-2">
            <Input placeholder={t.namePlaceholder} value={cv.fullName} onChange={(e) => setCv((p) => ({ ...p, fullName: e.target.value }))} />
            <Input placeholder={t.headlinePlaceholder} value={cv.headline} onChange={(e) => setCv((p) => ({ ...p, headline: e.target.value }))} />
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Email" value={cv.email} onChange={(e) => setCv((p) => ({ ...p, email: e.target.value }))} />
              <Input placeholder={t.phonePlaceholder} value={cv.phone} onChange={(e) => setCv((p) => ({ ...p, phone: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder={t.locationPlaceholder} value={cv.location} onChange={(e) => setCv((p) => ({ ...p, location: e.target.value }))} />
              <Input placeholder="LinkedIn / Web" value={cv.website} onChange={(e) => setCv((p) => ({ ...p, website: e.target.value }))} />
            </div>
            <Textarea rows={3} placeholder={t.sections.summary} value={cv.summary} onChange={(e) => setCv((p) => ({ ...p, summary: e.target.value }))} className="min-h-16 text-xs" />
          </div>
        </PanelGroup>

        <PanelGroup label={t.sections.experience}>
          <div className="grid max-h-52 gap-2 overflow-y-auto pr-1">
            {cv.experience.map((exp) => (
              <div key={exp.id} className="grid gap-1.5 rounded-lg border bg-background p-2">
                <div className="flex items-center gap-1">
                  <Input
                    placeholder={t.rolePlaceholder}
                    value={exp.role}
                    onChange={(e) => setCv((p) => ({ ...p, experience: p.experience.map((x) => (x.id === exp.id ? { ...x, role: e.target.value } : x)) }))}
                    className="h-8 text-xs font-medium"
                  />
                  {cv.experience.length > 1 && (
                    <Button variant="ghost" size="icon-xs" aria-label={t.remove} onClick={() => setCv((p) => ({ ...p, experience: p.experience.filter((x) => x.id !== exp.id) }))}>
                      <Trash2Icon className="size-3.5" />
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <Input
                    placeholder={t.companyPlaceholder}
                    value={exp.company}
                    onChange={(e) => setCv((p) => ({ ...p, experience: p.experience.map((x) => (x.id === exp.id ? { ...x, company: e.target.value } : x)) }))}
                    className="h-8 text-xs"
                  />
                  <Input
                    placeholder="2023 – 2026"
                    value={exp.period}
                    onChange={(e) => setCv((p) => ({ ...p, experience: p.experience.map((x) => (x.id === exp.id ? { ...x, period: e.target.value } : x)) }))}
                    className="h-8 text-xs"
                  />
                </div>
                <Textarea
                  rows={2}
                  placeholder={t.highlightsPlaceholder}
                  value={exp.highlights}
                  onChange={(e) => setCv((p) => ({ ...p, experience: p.experience.map((x) => (x.id === exp.id ? { ...x, highlights: e.target.value } : x)) }))}
                  className="min-h-14 text-xs"
                />
              </div>
            ))}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCv((p) => ({ ...p, experience: [...p.experience, { id: crypto.randomUUID(), role: "", company: "", period: "", highlights: "" }] }))}
          >
            <PlusIcon />
            {t.addExperience}
          </Button>
        </PanelGroup>

        <PanelGroup label={t.sections.education}>
          <div className="grid gap-2">
            {cv.education.map((edu) => (
              <div key={edu.id} className="grid gap-1.5 rounded-lg border bg-background p-2">
                <Input
                  placeholder={t.degreePlaceholder}
                  value={edu.degree}
                  onChange={(e) => setCv((p) => ({ ...p, education: p.education.map((x) => (x.id === edu.id ? { ...x, degree: e.target.value } : x)) }))}
                  className="h-8 text-xs font-medium"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <Input
                    placeholder={t.schoolPlaceholder}
                    value={edu.school}
                    onChange={(e) => setCv((p) => ({ ...p, education: p.education.map((x) => (x.id === edu.id ? { ...x, school: e.target.value } : x)) }))}
                    className="h-8 text-xs"
                  />
                  <Input
                    placeholder="2018 – 2022"
                    value={edu.period}
                    onChange={(e) => setCv((p) => ({ ...p, education: p.education.map((x) => (x.id === edu.id ? { ...x, period: e.target.value } : x)) }))}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            ))}
            <Input placeholder={t.sections.skills} value={cv.skills} onChange={(e) => setCv((p) => ({ ...p, skills: e.target.value }))} className="h-8 text-xs" />
            <Input placeholder={t.sections.languages} value={cv.languages} onChange={(e) => setCv((p) => ({ ...p, languages: e.target.value }))} className="h-8 text-xs" />
          </div>
        </PanelGroup>

        <PanelResult>
          <MainButton size="lg" className="w-full" disabled={exporting} onClick={() => void downloadPdf()}>
            <DownloadIcon />
            {t.downloadPdf}
          </MainButton>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
