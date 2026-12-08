import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { useEffect, useId, useState } from "react";
import { XIcon } from "~/components/icons";
import { SignatureField } from "~/components/signature-field";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import { encodeBytes } from "~/lib/base64";
import { useObjectUrl } from "~/lib/object-url";
import { type Signature, type SignatureState, useSignature } from "~/lib/signature";
import type { EncodedImage } from "./document";

type Encoded = { from: Signature; image: EncodedImage };

export function useEditorSignature() {
  const sign = useSignature();
  const [encoded, setEncoded] = useState<Encoded | null>(null);
  const { signature } = sign;

  useEffect(() => {
    if (!signature) return;
    let live = true;
    signature.blob.arrayBuffer().then((buffer) => {
      if (!live) return;
      const dataUrl = encodeBytes(new Uint8Array(buffer), "dataUrl", "image/png");
      setEncoded({ from: signature, image: { dataUrl, mime: "image/png", width: signature.width, height: signature.height } });
    }, () => undefined);
    return () => {
      live = false;
    };
  }, [signature]);

  return { sign, image: encoded && encoded.from === signature ? encoded.image : null };
}

export function SignatureDialog({
  open,
  sign,
  ready,
  onOpenChange,
  onUse,
}: {
  open: boolean;
  sign: SignatureState;
  ready: boolean;
  onOpenChange: (open: boolean) => void;
  onUse: () => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  const close = useMessages().components.gallery.close;
  const id = useId();
  const url = useObjectUrl(sign.signature?.blob ?? null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/20 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 dark:bg-black/50" />
      <DialogContent className="fixed top-[min(10vh,6rem)] left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100%-1.5rem))] -translate-x-1/2 gap-4 overflow-y-auto rounded-xl border bg-popover p-5 text-popover-foreground shadow-lg transition-[opacity,translate] duration-150 ease-out outline-none data-ending-style:opacity-0 data-starting-style:translate-y-1.5 data-starting-style:opacity-0">
        <div className="flex items-center justify-between gap-3">
          <DialogTitle id={id} className="text-[15px] font-medium">
            {t.signatureTitle}
          </DialogTitle>
          <DialogClose
            aria-label={close}
            className="-mr-1.5 grid size-8 place-items-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20"
          >
            <XIcon className="size-4" />
          </DialogClose>
        </div>
        <div className="grid gap-3">
          <SignatureField sign={sign} url={url} labelledBy={id} />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t.cancel}
          </Button>
          <Button disabled={!ready} onClick={onUse}>
            {t.useSignature}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
