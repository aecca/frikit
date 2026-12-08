import { cn } from "cn";
import type { Country } from "~/lib/country";

const uruguayStripes = [1, 3, 5, 7];

export function CountryFlag({ country, className }: { country: Country; className?: string }) {
  return (
    <svg
      viewBox="0 0 30 20"
      aria-hidden
      className={cn("h-3.5 w-5 shrink-0 overflow-hidden rounded-[3px] shadow-[0_0_0_0.5px_oklch(0_0_0/0.18)]", className)}
    >
      {country === "PE" && (
        <>
          <rect width="30" height="20" fill="#d91023" />
          <rect x="10" width="10" height="20" fill="#fff" />
        </>
      )}
      {country === "MX" && (
        <>
          <rect width="30" height="20" fill="#ce1126" />
          <rect width="20" height="20" fill="#fff" />
          <rect width="10" height="20" fill="#006847" />
          <circle cx="15" cy="10" r="2.6" fill="#8c6d39" />
        </>
      )}
      {country === "CO" && (
        <>
          <rect width="30" height="20" fill="#ce1126" />
          <rect width="30" height="15" fill="#003893" />
          <rect width="30" height="10" fill="#fcd116" />
        </>
      )}
      {country === "AR" && (
        <>
          <rect width="30" height="20" fill="#74acdf" />
          <rect y="6.67" width="30" height="6.67" fill="#fff" />
          <circle cx="15" cy="10" r="2.2" fill="#f6b40e" />
        </>
      )}
      {country === "CL" && (
        <>
          <rect width="30" height="20" fill="#d52b1e" />
          <rect width="30" height="10" fill="#fff" />
          <rect width="10" height="10" fill="#0039a6" />
          <path d="M5 2.1L5.68 4.07L7.76 4.1L6.09 5.36L6.7 7.35L5 6.15L3.3 7.35L3.91 5.36L2.24 4.1L4.32 4.07Z" fill="#fff" />
        </>
      )}
      {country === "EC" && (
        <>
          <rect width="30" height="20" fill="#ed1c24" />
          <rect width="30" height="15" fill="#034ea2" />
          <rect width="30" height="10" fill="#ffdd00" />
          <circle cx="15" cy="10" r="2.4" fill="#7a5c2e" />
        </>
      )}
      {country === "BR" && (
        <>
          <rect width="30" height="20" fill="#009c3b" />
          <path d="M3 10L15 2.6 27 10 15 17.4Z" fill="#ffdf00" />
          <circle cx="15" cy="10" r="4.7" fill="#002776" />
          <path d="M10.5 9.2Q15 7.7 19.6 10.6" fill="none" stroke="#fff" strokeWidth="0.9" />
        </>
      )}
      {country === "UY" && (
        <>
          <rect width="30" height="20" fill="#fff" />
          {uruguayStripes.map((stripe) => (
            <rect key={stripe} y={(stripe * 20) / 9} width="30" height={20 / 9} fill="#0038a8" />
          ))}
          <rect width={100 / 9} height={100 / 9} fill="#fff" />
          <circle cx={50 / 9} cy={50 / 9} r="3" fill="#fcd116" />
        </>
      )}
    </svg>
  );
}
