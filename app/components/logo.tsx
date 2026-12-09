const ink = "#1d1a18";

const petHead =
  "M32 60C17 60 6 50 6 35C6 26 8 16 11 8C12 5 15 4 17 6L26 14C28.5 13.3 30.2 13 32 13C33.8 13 35.5 13.3 38 14L47 6C49 4 52 5 53 8C56 16 58 26 58 35C58 50 47 60 32 60Z";

const petEars =
  "M13.2 10.4Q13.6 8.6 15.2 9.7L22.6 16.2Q17.6 18.4 15 22.6Q12.6 16.6 13.2 10.4ZM50.8 10.4Q50.4 8.6 48.8 9.7L41.4 16.2Q46.4 18.4 49 22.6Q51.4 16.6 50.8 10.4Z";

const petStripes = "M32 15.6V20.4M27.4 16.4 28.3 20.6M36.6 16.4 35.7 20.6";

const petWhiskers = "M2.6 45.8 11.6 47.6M3.2 51.4 11.8 50.6M61.4 45.8 52.4 47.6M60.8 51.4 52.2 50.6";

const petNose = "M29.3 48.4Q32 47.3 34.7 48.4Q34 50.7 32 51.7Q30 50.7 29.3 48.4Z";

const petMouth = "M32 51.7V53.2M28.9 53.6Q30.6 55.7 32 53.2Q33.4 55.7 35.1 53.6";

export function PetFace({
  outline,
  gaze,
  watching = false,
  sleeping = false,
}: {
  outline?: string;
  gaze?: string;
  watching?: boolean;
  sleeping?: boolean;
}) {
  return (
    <g className="pet-body" data-eyes={watching ? "" : undefined}>
      <path
        className="fill-brand"
        d={petHead}
        stroke={outline}
        strokeWidth={outline ? 2.05 : undefined}
        strokeLinejoin={outline ? "round" : undefined}
      />
      <path fill="#f7a29a" d={petEars} />
      <path d={petStripes} stroke={ink} strokeOpacity=".28" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="9" y="27" width="20" height="17" rx="7" fill="#fff" />
      <rect x="35" y="27" width="20" height="17" rx="7" fill="#fff" />
      <path d="M29 32Q32 29 35 32" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
      {sleeping ? (
        <path d="M14.5 35.5Q19.5 39.5 24.5 35.5M39.5 35.5Q44.5 39.5 49.5 35.5" fill="none" stroke={ink} strokeWidth="2.4" strokeLinecap="round" />
      ) : (
        <g className="pet-pupils" style={watching ? { translate: "var(--look-x, 0px) var(--look-y, 0px)" } : undefined}>
          <g transform={gaze}>
            <g className="pet-eye">
              <circle cx="20" cy="36" r="3.6" fill={ink} />
              <circle cx="21.25" cy="34.65" r="1.1" fill="#fff" />
            </g>
            <g className="pet-eye">
              <circle cx="44" cy="36" r="3.6" fill={ink} />
              <circle cx="45.25" cy="34.65" r="1.1" fill="#fff" />
            </g>
          </g>
        </g>
      )}
      <path
        className="pet-joy"
        d="M15.5 38Q20 32.5 24.5 38M39.5 38Q44 32.5 48.5 38"
        fill="none"
        stroke={ink}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path d={petWhiskers} stroke={outline ?? "currentColor"} strokeOpacity=".55" strokeWidth="1.3" strokeLinecap="round" />
      <path fill={ink} d={petNose} />
      <path d={petMouth} fill="none" stroke={ink} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

export function PetMark({ className, watching = false }: { className?: string; watching?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} overflow="visible" aria-hidden>
      <PetFace watching={watching} />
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
