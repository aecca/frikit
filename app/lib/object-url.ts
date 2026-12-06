import { useEffect, useState } from "react";

export function useObjectUrl(blob: Blob | null) {
  const [current, setCurrent] = useState<{ blob: Blob; url: string } | null>(null);

  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    setCurrent({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);

  return current && current.blob === blob ? current.url : null;
}
