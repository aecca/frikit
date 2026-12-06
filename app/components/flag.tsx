import { cn } from "cn";
import type { Lang } from "~/lib/paths";

const stripes = [0, 2, 4, 6, 8, 10, 12];

export function Flag({ lang, className }: { lang: Lang; className?: string }) {
  return (
    <svg
      viewBox="0 0 30 20"
      aria-hidden
      className={cn("h-3.5 w-5 shrink-0 overflow-hidden rounded-[3px] shadow-[0_0_0_0.5px_oklch(0_0_0/0.18)]", className)}
    >
      {lang === "es" && (
        <>
          <rect width="30" height="20" fill="#c60b1e" />
          <rect y="5" width="30" height="10" fill="#ffc400" />
        </>
      )}
      {lang === "pt" && (
        <>
          <rect width="30" height="20" fill="#009c3b" />
          <path d="M3 10L15 2.6 27 10 15 17.4Z" fill="#ffdf00" />
          <circle cx="15" cy="10" r="4.7" fill="#002776" />
          <path d="M10.5 9.2Q15 7.7 19.6 10.6" fill="none" stroke="#fff" strokeWidth="0.9" />
        </>
      )}
      {lang === "en" && (
        <>
          <rect width="30" height="20" fill="#fff" />
          {stripes.map((stripe) => (
            <rect key={stripe} y={(stripe * 20) / 13} width="30" height={20 / 13} fill="#b22234" />
          ))}
          <rect width="12.5" height={(7 * 20) / 13} fill="#3c3b6e" />
        </>
      )}
    </svg>
  );
}
