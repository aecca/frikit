import { cn } from "cn";
import type { ReactNode } from "react";

export const flagCountries = ["PE", "MX", "CO", "AR", "CL", "EC", "BR", "UY", "BO", "CR", "DO", "ES", "GT", "HN", "NI", "PA", "PT", "PY", "SV", "VE", "GB", "US"] as const;

export type FlagCountry = (typeof flagCountries)[number];

export function hasFlag(code: string): code is FlagCountry {
  return flagCountries.some((country) => country === code);
}

const uruguayStripes = [1, 3, 5, 7];

const hondurasStars = [
  [15, 10],
  [11.6, 8.3],
  [18.4, 8.3],
  [11.6, 11.7],
  [18.4, 11.7],
];

const venezuelaStars = [
  [11.05, 11.16],
  [11.78, 9.9],
  [12.9, 8.96],
  [14.27, 8.46],
  [15.73, 8.46],
  [17.1, 8.96],
  [18.22, 9.9],
  [18.95, 11.16],
];

const unitedStatesStripes = [0, 2, 4, 6, 8, 10, 12];

const unitedStatesStars = [2.2, 5.4, 8.6].flatMap((y) => [1.8, 4.6, 7.4, 10.2].map((x) => [x, y]));

const star = "M5 2.1L5.68 4.07L7.76 4.1L6.09 5.36L6.7 7.35L5 6.15L3.3 7.35L3.91 5.36L2.24 4.1L4.32 4.07Z";

function bands(top: string, middle: string, bottom: string) {
  return (
    <>
      <rect width="30" height="20" fill={bottom} />
      <rect width="30" height="13.34" fill={middle} />
      <rect width="30" height="6.67" fill={top} />
    </>
  );
}

const art: Record<FlagCountry, ReactNode> = {
  PE: (
    <>
      <rect width="30" height="20" fill="#d91023" />
      <rect x="10" width="10" height="20" fill="#fff" />
    </>
  ),
  MX: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <rect width="20" height="20" fill="#fff" />
      <rect width="10" height="20" fill="#006847" />
      <circle cx="15" cy="10" r="2.6" fill="#8c6d39" />
    </>
  ),
  CO: (
    <>
      <rect width="30" height="20" fill="#ce1126" />
      <rect width="30" height="15" fill="#003893" />
      <rect width="30" height="10" fill="#fcd116" />
    </>
  ),
  AR: (
    <>
      <rect width="30" height="20" fill="#74acdf" />
      <rect y="6.67" width="30" height="6.67" fill="#fff" />
      <circle cx="15" cy="10" r="2.2" fill="#f6b40e" />
    </>
  ),
  CL: (
    <>
      <rect width="30" height="20" fill="#d52b1e" />
      <rect width="30" height="10" fill="#fff" />
      <rect width="10" height="10" fill="#0039a6" />
      <path d={star} fill="#fff" />
    </>
  ),
  EC: (
    <>
      <rect width="30" height="20" fill="#ed1c24" />
      <rect width="30" height="15" fill="#034ea2" />
      <rect width="30" height="10" fill="#ffdd00" />
      <circle cx="15" cy="10" r="2.4" fill="#7a5c2e" />
    </>
  ),
  BR: (
    <>
      <rect width="30" height="20" fill="#009c3b" />
      <path d="M3 10L15 2.6 27 10 15 17.4Z" fill="#ffdf00" />
      <circle cx="15" cy="10" r="4.7" fill="#002776" />
      <path d="M10.5 9.2Q15 7.7 19.6 10.6" fill="none" stroke="#fff" strokeWidth="0.9" />
    </>
  ),
  UY: (
    <>
      <rect width="30" height="20" fill="#fff" />
      {uruguayStripes.map((stripe) => (
        <rect key={stripe} y={(stripe * 20) / 9} width="30" height={20 / 9} fill="#0038a8" />
      ))}
      <rect width={100 / 9} height={100 / 9} fill="#fff" />
      <circle cx={50 / 9} cy={50 / 9} r="3" fill="#fcd116" />
    </>
  ),
  BO: bands("#d52b1e", "#f9e300", "#007934"),
  CR: (
    <>
      <rect width="30" height="20" fill="#002b7f" />
      <rect y="3.33" width="30" height="13.34" fill="#fff" />
      <rect y="6.67" width="30" height="6.66" fill="#ce1126" />
    </>
  ),
  DO: (
    <>
      <rect width="30" height="20" fill="#fff" />
      <rect width="13" height="8" fill="#002d62" />
      <rect x="17" y="12" width="13" height="8" fill="#002d62" />
      <rect x="17" width="13" height="8" fill="#ce1126" />
      <rect y="12" width="13" height="8" fill="#ce1126" />
    </>
  ),
  ES: (
    <>
      <rect width="30" height="20" fill="#aa151b" />
      <rect y="5" width="30" height="10" fill="#f1bf00" />
    </>
  ),
  GT: (
    <>
      <rect width="30" height="20" fill="#4997d0" />
      <rect x="10" width="10" height="20" fill="#fff" />
    </>
  ),
  HN: (
    <>
      {bands("#00bce4", "#fff", "#00bce4")}
      {hondurasStars.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="0.75" fill="#00bce4" />
      ))}
    </>
  ),
  NI: (
    <>
      {bands("#0067c6", "#fff", "#0067c6")}
      <circle cx="15" cy="10" r="2.2" fill="none" stroke="#c9a227" strokeWidth="0.7" />
      <path d="M15 8.5L16.3 10.9H13.7Z" fill="#3a8fd6" />
    </>
  ),
  PA: (
    <>
      <rect width="30" height="20" fill="#fff" />
      <rect x="15" width="15" height="10" fill="#da121a" />
      <rect y="10" width="15" height="10" fill="#072357" />
      <path d={star} transform="translate(2.5 0)" fill="#072357" />
      <path d={star} transform="translate(17.5 10)" fill="#da121a" />
    </>
  ),
  PT: (
    <>
      <rect width="30" height="20" fill="#da291c" />
      <rect width="12" height="20" fill="#046a38" />
      <circle cx="12" cy="10" r="3.6" fill="#ffe000" />
      <rect x="10.6" y="8.4" width="2.8" height="3.4" rx="0.6" fill="#fff" stroke="#da291c" strokeWidth="0.7" />
    </>
  ),
  PY: (
    <>
      {bands("#d52b1e", "#fff", "#0038a8")}
      <circle cx="15" cy="10" r="2.3" fill="none" stroke="#1f7a3a" strokeWidth="0.7" />
      <circle cx="15" cy="10" r="0.9" fill="#f9d616" />
    </>
  ),
  SV: (
    <>
      {bands("#0f47af", "#fff", "#0f47af")}
      <circle cx="15" cy="10" r="2.2" fill="none" stroke="#5a8f2e" strokeWidth="0.7" />
      <path d="M15 8.4L16.4 11H13.6Z" fill="#e6b31e" />
    </>
  ),
  VE: (
    <>
      {bands("#ffcc00", "#00247d", "#cf142b")}
      {venezuelaStars.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="0.5" fill="#fff" />
      ))}
    </>
  ),
  GB: (
    <>
      <rect width="30" height="20" fill="#012169" />
      <path d="M0 0L30 20M30 0L0 20" stroke="#fff" strokeWidth="4" />
      <path d="M0 0L30 20M30 0L0 20" stroke="#c8102e" strokeWidth="1.3" />
      <path d="M15 0V20M0 10H30" stroke="#fff" strokeWidth="6" />
      <path d="M15 0V20M0 10H30" stroke="#c8102e" strokeWidth="3.6" />
    </>
  ),
  US: (
    <>
      <rect width="30" height="20" fill="#fff" />
      {unitedStatesStripes.map((stripe) => (
        <rect key={stripe} y={(stripe * 20) / 13} width="30" height={20 / 13} fill="#b22234" />
      ))}
      <rect width="12" height={140 / 13} fill="#3c3b6e" />
      {unitedStatesStars.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="0.55" fill="#fff" />
      ))}
    </>
  ),
};

export function CountryFlag({ country, className }: { country: FlagCountry; className?: string }) {
  return (
    <svg
      viewBox="0 0 30 20"
      aria-hidden
      className={cn("h-3.5 w-5 shrink-0 overflow-hidden rounded-[3px] shadow-[0_0_0_0.5px_oklch(0_0_0/0.18)]", className)}
    >
      {art[country]}
    </svg>
  );
}
