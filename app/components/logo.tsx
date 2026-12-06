function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <rect width="64" height="64" rx="16" className="fill-brand" />
      <path
        fill="#fff"
        fillRule="evenodd"
        d="M10 24H26A3 3 0 0 1 29 27V34.5A8 8 0 0 1 21 42.5H15A8 8 0 0 1 7 34.5V27A3 3 0 0 1 10 24ZM12 29.5H24A1 1 0 0 1 25 30.5V34A4.5 4.5 0 0 1 20.5 38.5H15.5A4.5 4.5 0 0 1 11 34V30.5A1 1 0 0 1 12 29.5ZM38 24H54A3 3 0 0 1 57 27V34.5A8 8 0 0 1 49 42.5H43A8 8 0 0 1 35 34.5V27A3 3 0 0 1 38 24ZM40 29.5H52A1 1 0 0 1 53 30.5V34A4.5 4.5 0 0 1 48.5 38.5H43.5A4.5 4.5 0 0 1 39 34V30.5A1 1 0 0 1 40 29.5Z"
      />
      <path d="M27.5 29Q32 24.5 36.5 29" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <LogoMark className="size-7" />
      <span className="text-[18px] font-semibold tracking-[-0.02em]">frikit</span>
    </span>
  );
}
