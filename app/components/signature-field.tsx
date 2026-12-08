import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import { ImageUpIcon } from "~/components/icons";
import { SignaturePad } from "~/components/signature-pad";
import { buttonVariants } from "~/components/ui/button-variants";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { fileAccept } from "~/lib/file-kinds";
import type { Photo, SignatureState } from "~/lib/signature";
import { useRemembering } from "~/lib/stored";

function PhotoStatus({ photo, url }: { photo: Photo | null; url: string | null }) {
  const t = useMessages().components.signature;
  if (photo?.signature && url) {
    return (
      <div className="grid aspect-[5/2] w-full place-items-center rounded-lg border border-input bg-white p-4">
        <img src={url} alt={t.photoAlt} className="max-h-full max-w-full object-contain" />
      </div>
    );
  }
  if (!photo) return null;
  return <p className={cn("text-sm", photo.problem ? "text-destructive" : "text-muted-foreground")}>{photo.problem ? t.problems[photo.problem] : t.readingPhoto}</p>;
}

function PhotoSignature({ photo, url, onChoose }: { photo: Photo | null; url: string | null; onChoose: (file: File) => void }) {
  const t = useMessages().components.signature;
  return (
    <div className="grid justify-items-start gap-3">
      <PhotoStatus photo={photo} url={url} />
      <FileInput
        accept={fileAccept.image}
        value={[]}
        onValueChange={(files) => {
          if (files[0]) onChoose(files[0]);
        }}
      >
        <FileInputTrigger className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
          <ImageUpIcon />
          {photo ? t.otherPhoto : t.choosePhoto}
        </FileInputTrigger>
      </FileInput>
    </div>
  );
}

export function SignatureField({ sign, url, labelledBy }: { sign: SignatureState; url: string | null; labelledBy?: string }) {
  const t = useMessages().components.signature;
  const remember = useRemembering();
  return (
    <>
      <SegmentedControl
        aria-labelledby={labelledBy}
        value={sign.mode}
        onValueChange={sign.switchMode}
        options={[
          { value: "draw", label: t.modes.draw },
          { value: "photo", label: t.modes.photo },
        ]}
        className="w-full"
      />
      {sign.mode === "draw" ? (
        <SignaturePad strokes={sign.strokes} onStrokesChange={sign.draw} />
      ) : (
        <PhotoSignature photo={sign.photo} url={url} onChoose={sign.choosePhoto} />
      )}
      {remember && sign.signature && (
        <Label className="flex w-fit items-start gap-2 leading-snug font-normal">
          <Checkbox className="mt-0.5" checked={sign.keeping} onCheckedChange={(checked) => sign.setKeeping(checked === true)} />
          {t.remember}
        </Label>
      )}
    </>
  );
}
