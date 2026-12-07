import { useEffect, useMemo, useRef } from "react";
import { ImageIcon, ImageOffIcon } from "~/components/icons";
import { decodeImage, encodeCanvas, fitWithin, paint } from "~/lib/image";
import { isHeif } from "./types";

const previewSide = 1600;

export function usePreviews() {
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const created = urls.current;
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  return useMemo(() => {
    function keep(url: string) {
      urls.current.add(url);
      return url;
    }
    function track(blob: Blob) {
      return keep(URL.createObjectURL(blob));
    }
    return {
      track,
      direct: (file: File) => (isHeif(file) ? undefined : track(file)),
      release(url: string | undefined) {
        if (!url) return;
        URL.revokeObjectURL(url);
        urls.current.delete(url);
      },
    };
  }, []);
}

export async function previewOf(image: ImageBitmap) {
  const size = fitWithin(image.width, image.height, previewSide, previewSide);
  const canvas = paint(image, size.width, size.height);
  try {
    return await encodeCanvas(canvas, "jpeg", 0.85);
  } finally {
    canvas.width = 0;
  }
}

export async function decodePreview(file: Blob) {
  const image = await decodeImage(file);
  try {
    return await previewOf(image);
  } finally {
    image.close();
  }
}

export function thumbnail(preview: string | undefined, broken = false) {
  if (preview && !broken) return { preview };
  const Icon = broken ? ImageOffIcon : ImageIcon;
  return {
    icon: (
      <span className="flex size-11 items-center justify-center">
        <Icon />
      </span>
    ),
  };
}
