import { useId, useRef, useState } from "react";
import { Link } from "react-router";
import { EraserIcon, ImagePlusIcon, XIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useLang, useMessages } from "~/i18n/context";
import { useVisitorView } from "~/lib/country";
import { pngLogo } from "~/lib/logo";
import { changeProfile, clearProfile, isBlankProfile, type ProfileText, taxIdNames, useProfile } from "~/lib/profile";
import { toolById, toolHref } from "~/lib/registry";
import { forgetKeptSignature, type KeptSignature, smoothPath, strokesBox, useKeptSignature } from "~/lib/signature";
import { useRemembering } from "~/lib/stored";

const fieldTypes: Record<ProfileText, { type: string; autoComplete: string; wide?: boolean }> = {
  name: { type: "text", autoComplete: "name" },
  company: { type: "text", autoComplete: "organization" },
  taxId: { type: "text", autoComplete: "off" },
  email: { type: "email", autoComplete: "email" },
  phone: { type: "tel", autoComplete: "tel" },
  website: { type: "url", autoComplete: "url" },
  address: { type: "text", autoComplete: "street-address", wide: true },
};

const fieldOrder: readonly ProfileText[] = ["name", "company", "taxId", "email", "phone", "website", "address"];

function SignaturePreview({ signature }: { signature: KeptSignature }) {
  if (signature.kind === "photo") return <img src={signature.image} alt="" className="h-full w-auto max-w-full object-contain" />;
  const box = strokesBox(signature.strokes);
  return (
    <svg viewBox={box.viewBox} className="h-full w-auto max-w-full" aria-hidden>
      {signature.strokes.map((stroke, index) => (
        <path key={index} d={smoothPath(stroke)} fill="none" stroke="currentColor" strokeWidth={box.line} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

export function ProfileCard() {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.settings.profile;
  const id = useId();
  const profile = useProfile();
  const view = useVisitorView();
  const remember = useRemembering();
  const signature = useKeptSignature();
  const input = useRef<HTMLInputElement>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const label = (field: ProfileText) => (field === "taxId" && view !== "any" && view !== "other" ? (taxIdNames[view] ?? t.taxId) : t[field]);
  const signer = toolById("pdf-sign");

  async function pick(file: File | undefined) {
    if (!file) return;
    try {
      changeProfile({ logo: await pngLogo(file) });
      setLogoFailed(false);
    } catch {
      setLogoFailed(true);
    }
  }

  return (
    <section id="profile" aria-labelledby={`${id}-title`} className="mt-8 scroll-mt-20 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="grid min-w-0 flex-1 basis-64 gap-1">
          <h2 id={`${id}-title`} className="text-[15px] font-semibold">
            {t.title}
          </h2>
          <p className="text-sm text-pretty text-muted-foreground">{t.subtitle}</p>
        </div>
        {!isBlankProfile(profile) && (
          <Button variant="ghost" size="sm" onClick={clearProfile}>
            <EraserIcon aria-hidden />
            {t.clear}
          </Button>
        )}
      </div>

      <div className="mt-5 grid gap-x-4 gap-y-3 sm:grid-cols-2">
        {fieldOrder.map((field) => (
          <div key={field} className={fieldTypes[field].wide ? "grid gap-1.5 sm:col-span-2" : "grid gap-1.5"}>
            <Label htmlFor={`${id}-${field}`}>{label(field)}</Label>
            <Input
              id={`${id}-${field}`}
              type={fieldTypes[field].type}
              autoComplete={fieldTypes[field].autoComplete}
              value={profile[field]}
              onChange={(event) => changeProfile({ [field]: event.target.value })}
            />
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-4 border-t pt-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="grid gap-2">
          <span className="text-sm font-medium">{t.logo}</span>
          <div className="flex flex-wrap items-center gap-2">
            {profile.logo && (
              <span className="grid h-10 max-w-32 place-items-center rounded-md border bg-white p-1">
                <img src={profile.logo} alt="" className="max-h-full max-w-full object-contain" />
              </span>
            )}
            <input
              ref={input}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                void pick(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <Button variant="outline" size="sm" onClick={() => input.current?.click()}>
              <ImagePlusIcon aria-hidden />
              {profile.logo ? t.changeLogo : t.addLogo}
            </Button>
            {profile.logo && (
              <Button variant="ghost" size="icon-sm" aria-label={t.removeLogo} onClick={() => changeProfile({ logo: "" })}>
                <XIcon />
              </Button>
            )}
          </div>
          {logoFailed && (
            <p role="alert" className="text-[13px] text-pretty text-destructive">
              {t.logoFailed}
            </p>
          )}
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor={`${id}-color`}>{t.color}</Label>
          <input
            id={`${id}-color`}
            type="color"
            value={profile.color || "#ea580c"}
            onChange={(event) => changeProfile({ color: event.target.value })}
            className="h-8 w-12 cursor-pointer rounded-md border border-input bg-card p-0.5"
          />
        </div>
      </div>

      <div className="mt-4 grid gap-2 border-t pt-4">
        <span className="text-sm font-medium">{t.signature}</span>
        {signature ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-12 max-w-56 items-center rounded-md border bg-white px-2 text-zinc-900">
              <SignaturePreview signature={signature} />
            </span>
            <Button variant="ghost" size="sm" onClick={forgetKeptSignature}>
              <EraserIcon aria-hidden />
              {t.removeSignature}
            </Button>
          </div>
        ) : (
          <p className="text-[13px] text-pretty text-muted-foreground">
            {t.noSignature}{" "}
            <Link viewTransition to={toolHref(signer, lang)} className="text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground">
              {t.drawSignature(messages.tools["pdf-sign"].name)}
            </Link>
          </p>
        )}
      </div>

      {!remember && <p className="mt-4 border-t pt-4 text-[13px] text-pretty text-muted-foreground">{t.forgetting}</p>}
    </section>
  );
}
