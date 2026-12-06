export const catHead =
  "M32 60C17 60 6 50 6 35C6 26 8 16 11 8C12 5 15 4 17 6L26 14C28.5 13.3 30.2 13 32 13C33.8 13 35.5 13.3 38 14L47 6C49 4 52 5 53 8C56 16 58 26 58 35C58 50 47 60 32 60Z";

export const catEars = "M13 11L22 17.5L15 22ZM51 11L42 17.5L49 22Z";

export const catNose = "M29.5 49H34.5L32 52Z";

export function PetMark({ className, watching = false }: { className?: string; watching?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} overflow="visible" aria-hidden>
      <g className="pet-body">
        <path className="fill-brand" d={catHead} />
        <path fill="#1d1a18" opacity=".18" d={catEars} />
        <rect x="9" y="27" width="20" height="17" rx="7" fill="#fff" />
        <rect x="35" y="27" width="20" height="17" rx="7" fill="#fff" />
        <path d="M29 32Q32 29 35 32" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
        <g
          fill="#1d1a18"
          className="pet-pupils"
          style={watching ? { translate: "var(--look-x, 0px) var(--look-y, 0px)" } : undefined}
        >
          <circle cx="20" cy="36" r="3.6" />
          <circle cx="44" cy="36" r="3.6" />
        </g>
        <path
          className="pet-joy"
          d="M15.5 38Q20 32.5 24.5 38M39.5 38Q44 32.5 48.5 38"
          fill="none"
          stroke="#1d1a18"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path d={catNose} fill="#1d1a18" stroke="#1d1a18" strokeWidth="2" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <PetMark className="size-7" />
      <span className="text-[18px] font-semibold tracking-[-0.02em] md:rail:hidden">frikit</span>
    </span>
  );
}
