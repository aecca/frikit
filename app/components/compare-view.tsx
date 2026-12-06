import { cn } from "cn";
import { ChevronsLeftRightIcon } from "lucide-react";
import { type CSSProperties, useState } from "react";

const checkers = "bg-[repeating-conic-gradient(oklch(0_0_0/6%)_0_25%,transparent_0_50%)] bg-size-[16px_16px]";

function Tag({ side, children }: { side: "left" | "right"; children: string }) {
  return (
    <span
      className={cn(
        "pointer-events-none absolute top-2.5 rounded-full bg-black/55 px-2 py-0.5 text-xs font-medium text-white backdrop-blur-sm",
        side === "left" ? "left-2.5" : "right-2.5",
      )}
    >
      {children}
    </span>
  );
}

export function CompareView({
  before,
  after,
  afterSurface,
  beforeLabel,
  afterLabel,
  label,
  className,
}: {
  before?: string;
  after?: string;
  afterSurface?: "checkers" | string;
  beforeLabel: string;
  afterLabel: string;
  label: string;
  className?: string;
}) {
  const [position, setPosition] = useState(50);
  const [ratio, setRatio] = useState(4 / 3);
  const both = before !== undefined && after !== undefined;
  const single = before ?? after;

  return (
    <div
      className={cn(
        "relative grid min-h-[min(55dvh,26rem)] flex-1 place-items-center [container-type:size] @max-2xl/main:aspect-(--ratio) @max-2xl/main:max-h-[65dvh] @max-2xl/main:min-h-0 @max-2xl/main:flex-none",
        className,
      )}
      style={{ "--ratio": ratio } as CSSProperties}
    >
      <div
        className={cn(
          "relative overflow-hidden rounded-md shadow-[0_1px_3px_oklch(0_0_0/12%)] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring",
          checkers,
        )}
        style={{ width: `min(100cqw, 100cqh * ${ratio})`, aspectRatio: ratio }}
      >
        {single && (
          <img
            src={single}
            alt=""
            draggable={false}
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              if (naturalWidth && naturalHeight) setRatio(naturalWidth / naturalHeight);
            }}
            className="pointer-events-none absolute inset-0 size-full object-contain"
          />
        )}
        {both && (
          <>
            <div
              className={cn(
                "pointer-events-none absolute inset-0",
                afterSurface === "checkers" && "bg-card",
                afterSurface === "checkers" && checkers,
              )}
              style={{
                clipPath: `inset(0 0 0 ${position}%)`,
                backgroundColor: afterSurface && afterSurface !== "checkers" ? afterSurface : undefined,
              }}
            >
              <img src={after} alt="" draggable={false} className="size-full object-contain" />
            </div>
            <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_0.5px_oklch(0_0_0/25%)]" style={{ left: `${position}%` }}>
              <span className="absolute top-1/2 left-1/2 grid size-8 -translate-1/2 place-items-center rounded-full bg-white text-foreground shadow-md">
                <ChevronsLeftRightIcon className="size-4" />
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={0.5}
              value={position}
              aria-label={label}
              onChange={(event) => setPosition(Number(event.target.value))}
              className="absolute inset-0 size-full cursor-ew-resize opacity-0"
            />
            <Tag side="left">{beforeLabel}</Tag>
            <Tag side="right">{afterLabel}</Tag>
          </>
        )}
      </div>
    </div>
  );
}
