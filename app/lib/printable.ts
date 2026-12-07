import { useEffect, useState } from "react";
import { lostCharacters, standardCharset } from "./pdf-text";

export function useLostCharacters(text: string) {
  const [charset, setCharset] = useState<ReadonlySet<number> | null>(null);

  useEffect(() => {
    let live = true;
    void standardCharset().then((value) => {
      if (live) setCharset(value);
    });
    return () => {
      live = false;
    };
  }, []);

  return charset ? lostCharacters(text, charset) : [];
}
