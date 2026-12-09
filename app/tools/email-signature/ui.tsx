import { useMemo, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { CheckIcon, CopyIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { ProfileSync } from "~/components/profile-sync";
import { SavedNote } from "~/components/saved-note";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { getProfile, type Profile, useProfile } from "~/lib/profile";
import { storedValue } from "~/lib/stored";
import { buildSignatureHtml, buildUtmUrl, readSignature, sampleContact, type SignatureInput, type UtmInput } from "./logic";

const COLORS = ["#ea580c", "#1d4ed8", "#0f766e", "#18181b", "#7c3aed"];
const savedSignature = storedValue<SignatureInput | null>("frikit:email-signature", readSignature, null);

function withProfile(sig: SignatureInput, profile: Profile): SignatureInput {
  return {
    ...sig,
    fullName: profile.name || sig.fullName,
    company: profile.company || sig.company,
    email: profile.email || sig.email,
    phone: profile.phone || sig.phone,
    website: profile.website || sig.website,
    accentHex: profile.color || sig.accentHex,
  };
}

function ownPart(sig: SignatureInput, sample: SignatureInput): Partial<Profile> {
  const own = (value: string, example: string) => (value === example ? "" : value);
  return {
    name: own(sig.fullName, sample.fullName),
    company: own(sig.company, sample.company),
    email: own(sig.email, sample.email),
    phone: own(sig.phone, sample.phone),
    website: own(sig.website, sample.website),
    color: own(sig.accentHex, sample.accentHex),
  };
}

export default function EmailSignatureTool({ lang: _lang }: { lang: Lang }) {
  const texts = useMessages().tools["email-signature"];
  const t = texts.ui;
  const [tab, setTab] = useState<"signature" | "utm">("signature");
  const [richCopied, setRichCopied] = useState(false);

  const sample = useMemo<SignatureInput>(
    () => ({
      fullName: t.sampleName,
      role: t.sampleRole,
      ...sampleContact,
      layout: "bar",
    }),
    [t],
  );
  const profile = useProfile();
  const kept = savedSignature.use();
  const sig = kept ?? withProfile(sample, profile);
  const fromProfile = withProfile(sig, profile);
  const usable = (["fullName", "company", "email", "phone", "website", "accentHex"] as const).some((field) => fromProfile[field] !== sig[field]);

  function setSig(change: (current: SignatureInput) => SignatureInput) {
    savedSignature.set(change(savedSignature.get() ?? withProfile(sample, getProfile())));
  }

  const [utm, setUtm] = useState<UtmInput>({
    baseUrl: "https://frikit.app/tipo-de-cambio-dolar",
    source: "whatsapp",
    medium: "social",
    campaign: "lanzamiento",
    term: "",
    content: "",
  });

  const html = useMemo(() => buildSignatureHtml(sig), [sig]);
  const utmUrl = useMemo(() => buildUtmUrl(utm), [utm]);

  async function copyRichSignature() {
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        const plain = `${sig.fullName}\n${sig.role} · ${sig.company}\n${sig.email} | ${sig.phone} | ${sig.website}`;
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([plain], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(html);
      }
      setRichCopied(true);
      setTimeout(() => setRichCopied(false), 1800);
    } catch {
      await navigator.clipboard?.writeText(html);
    }
  }

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-4">
        <SegmentedControl
          aria-label={t.modeLabel}
          value={tab}
          onValueChange={setTab}
          options={[
            { value: "signature", label: t.modes.signature },
            { value: "utm", label: t.modes.utm },
          ]}
        />

        {tab === "signature" ? (
          <>
            <section className="grid gap-3 rounded-xl border bg-white p-6 text-zinc-900 shadow-xs">
              <p className="text-xs text-zinc-400">{t.previewLabel}</p>
              <div dangerouslySetInnerHTML={{ __html: html }} />
            </section>
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{t.htmlCodeLabel}</span>
                <CopyButton value={html} size="sm" />
              </div>
              <CodeView code={html} language="html" lineNumbers className="max-h-60" />
            </div>
          </>
        ) : (
          <section className="grid gap-4 rounded-xl border bg-card p-5">
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "WhatsApp", source: "whatsapp", medium: "social" },
                { label: "Instagram", source: "instagram", medium: "social" },
                { label: "Google Ads", source: "google", medium: "cpc" },
                { label: "Newsletter", source: "newsletter", medium: "email" },
                { label: "LinkedIn", source: "linkedin", medium: "social" },
              ].map((p) => (
                <Button
                  key={p.label}
                  variant="outline"
                  size="sm"
                  onClick={() => setUtm((prev) => ({ ...prev, source: p.source, medium: p.medium }))}
                >
                  {p.label}
                </Button>
              ))}
            </div>
            <div className="grid gap-2 rounded-xl border bg-background p-4">
              <span className="text-xs text-muted-foreground">{t.utmResultLabel}</span>
              <p className="break-all font-mono text-sm font-medium">{utmUrl ?? t.invalidUrl}</p>
            </div>
            {utmUrl && (
              <div>
                <CopyButton value={utmUrl} label={t.copyUtm} />
              </div>
            )}
          </section>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        {tab === "signature" ? (
          <>
            <PanelGroup label={t.styleLabel}>
              <SegmentedControl
                aria-label={t.styleLabel}
                value={sig.layout}
                onValueChange={(layout) => setSig((p) => ({ ...p, layout }))}
                options={[
                  { value: "bar", label: t.layouts.bar },
                  { value: "card", label: t.layouts.card },
                  { value: "compact", label: t.layouts.compact },
                ]}
              />
              <div className="flex gap-2 pt-1">
                {COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={hex}
                    onClick={() => setSig((p) => ({ ...p, accentHex: hex }))}
                    className="size-6 rounded-full border-2"
                    style={{ background: hex, borderColor: sig.accentHex === hex ? "var(--foreground)" : "transparent" }}
                  />
                ))}
              </div>
            </PanelGroup>
            <PanelGroup
              label={t.fieldsLabel}
              value={<ProfileSync found={ownPart(sig, sample)} usable={usable} onUse={(chosen) => setSig((current) => withProfile(current, chosen))} />}
            >
              <div className="grid gap-2">
                <Input placeholder={t.nameLabel} value={sig.fullName} onChange={(e) => setSig((p) => ({ ...p, fullName: e.target.value }))} />
                <Input placeholder={t.roleLabel} value={sig.role} onChange={(e) => setSig((p) => ({ ...p, role: e.target.value }))} />
                <Input placeholder={t.companyLabel} value={sig.company} onChange={(e) => setSig((p) => ({ ...p, company: e.target.value }))} />
                <Input placeholder="Email" value={sig.email} onChange={(e) => setSig((p) => ({ ...p, email: e.target.value }))} />
                <Input placeholder={t.phoneLabel} value={sig.phone} onChange={(e) => setSig((p) => ({ ...p, phone: e.target.value }))} />
                <Input placeholder="Web" value={sig.website} onChange={(e) => setSig((p) => ({ ...p, website: e.target.value }))} />
                <Input placeholder="LinkedIn" value={sig.linkedin} onChange={(e) => setSig((p) => ({ ...p, linkedin: e.target.value }))} />
              </div>
              <SavedNote saved={t.savedHere} unsaved={t.notSaved} manage={t.manage} />
            </PanelGroup>
            <PanelResult>
              <MainButton size="lg" className="w-full" onClick={() => void copyRichSignature()}>
                {richCopied ? <CheckIcon /> : <CopyIcon />}
                {richCopied ? t.copiedRich : t.copyRich}
              </MainButton>
            </PanelResult>
          </>
        ) : (
          <PanelGroup label={t.utmFieldsLabel}>
            <div className="grid gap-2.5">
              <div className="grid gap-1">
                <Label className="text-xs font-normal text-muted-foreground">URL</Label>
                <Input value={utm.baseUrl} onChange={(e) => setUtm((p) => ({ ...p, baseUrl: e.target.value }))} />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs font-normal text-muted-foreground">utm_source</Label>
                <Input value={utm.source} onChange={(e) => setUtm((p) => ({ ...p, source: e.target.value }))} />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs font-normal text-muted-foreground">utm_medium</Label>
                <Input value={utm.medium} onChange={(e) => setUtm((p) => ({ ...p, medium: e.target.value }))} />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs font-normal text-muted-foreground">utm_campaign</Label>
                <Input value={utm.campaign} onChange={(e) => setUtm((p) => ({ ...p, campaign: e.target.value }))} />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs font-normal text-muted-foreground">utm_content ({t.optional})</Label>
                <Input value={utm.content ?? ""} onChange={(e) => setUtm((p) => ({ ...p, content: e.target.value }))} />
              </div>
            </div>
          </PanelGroup>
        )}
      </Panel>
    </Workspace>
  );
}
