import { cn } from "cn";
import { type CSSProperties, type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PetFace } from "~/components/logo";
import { cheer } from "~/lib/pet";

const furDeep = "oklch(0.55 0.18 38)";
const furFar = "oklch(0.6 0.18 40)";
const stripe = "oklch(0.5 0.16 36)";
const cream = "oklch(0.955 0.03 72)";
const creamShade = "oklch(0.86 0.04 65)";
const creamFar = "oklch(0.9 0.035 70)";

const tailRoot = "M90 123C84 129.5 70 131 56 130.6C46 130.3 38.6 128.4 35.6 124.6";
const tailTips = {
  idle: ["C34 122.6 34 120 35.8 118", "C33.4 122 32.8 118.4 34.6 115.6", "C34.6 123.2 36 120.8 38.6 119.6", "C34 122.6 34 120 35.8 118"],
  working: ["C34 122.6 34 120 35.8 118", "C33.2 121.8 32.4 117.8 34.4 115", "C34 122.6 34 120 35.8 118"],
};

function Tail({ mood, moving }: { mood: "idle" | "working"; moving: boolean }) {
  const frames = tailTips[mood].map((tip) => `${tailRoot}${tip}`);
  return (
    <path d={frames[0]} fill="none" className="cat-tail stroke-brand" strokeWidth="7.4" strokeLinecap="round">
      {moving ? (
        <animate
          attributeName="d"
          dur={mood === "working" ? "1.4s" : "4.2s"}
          repeatCount="indefinite"
          calcMode="spline"
          keyTimes={frames.map((_, index) => (index / (frames.length - 1)).toFixed(3)).join(";")}
          keySplines={frames.slice(1).map(() => "0.45 0 0.55 1").join(";")}
          values={frames.join(";")}
        />
      ) : null}
    </path>
  );
}

const sittingBody = "M48 56C43 63 40 72 39.5 82C39.2 88 37.5 93 35.5 99C32.5 107 32 116 35 122C37 126.5 41.5 128.3 47 128.3H81C86.5 128.3 91 126.5 93 122C96 116 95.5 107 92.5 99C90.5 93 88.8 88 88.5 82C88 72 85 63 80 56Z";
const sittingShade = "M80 56C85 63 88 72 88.5 82C88.8 88 90.5 93 92.5 99C95.5 107 96 116 93 122C91 126.5 86.5 128.3 81 128.3H78C85 124 87 112 84.4 101C82 91 81 72 76 60Z";
const bib = "M52.6 56.4C54.6 66 57.6 80 62 92C62.8 93.8 65.2 93.8 66 92C70.4 80 73.4 66 75.4 56.4C71.6 58 67.8 58.8 64 58.8C60.2 58.8 56.4 58 52.6 56.4Z";
const sittingStripes = "M42.4 70.4C45.4 71.2 47.8 73.6 49 76.8M40.4 80.6C44 81 46.8 83.4 48.2 86.8M85.6 70.4C82.6 71.2 80.2 73.6 79 76.8M87.6 80.6C84 81 81.2 83.4 79.8 86.8";
const haunchLines = "M47.6 99C42.6 103.6 41.4 113 43.6 121.6M80.4 99C85.4 103.6 86.6 113 84.4 121.6";
const frontLegs = {
  left: {
    leg: "M51.2 85C50.8 97 51.2 109 52 121H61.6C62.4 109 62.8 97 62.4 85Z",
    edge: "M51.2 85C50.8 97 51.2 109 52 121",
    paw: "M50.2 122C50.2 119.2 53 117.8 56.8 117.8C60.8 117.8 63.4 119.2 63.4 122.2C63.4 126 60.6 128.4 56.8 128.4C53 128.4 50.2 126 50.2 122Z",
    toes: "M54.4 124.6V127.8M59.2 124.6V127.8",
  },
  right: {
    leg: "M76.8 85C77.2 97 76.8 109 76 121H66.4C65.6 109 65.2 97 65.6 85Z",
    edge: "M76.8 85C77.2 97 76.8 109 76 121",
    paw: "M77.8 122C77.8 119.2 75 117.8 71.2 117.8C67.2 117.8 64.6 119.2 64.6 122.2C64.6 126 67.4 128.4 71.2 128.4C75 128.4 77.8 126 77.8 122Z",
    toes: "M68.8 124.6V127.8M73.6 124.6V127.8",
  },
};

function FrontLeg({ side }: { side: "left" | "right" }) {
  const part = frontLegs[side];
  return (
    <g className={cn("cat-paw", side === "left" ? "cat-paw-left" : "cat-paw-right")}>
      <path d={part.leg} className="fill-brand" />
      <path d={part.edge} fill="none" stroke={furDeep} strokeOpacity=".45" strokeWidth="1.2" strokeLinecap="round" />
      <path d={part.paw} fill={cream} />
      <path d={part.toes} stroke={creamShade} strokeWidth="0.9" strokeLinecap="round" />
    </g>
  );
}

export function PetCat({ className, mood = "idle" }: { className?: string; mood?: "idle" | "working" }) {
  const svg = useRef<SVGSVGElement>(null);
  const moving = useMoving();
  useGaze(svg);
  return (
    <svg ref={svg} viewBox="0 0 128 132" overflow="visible" data-mood={mood} className={cn("pet-cat", mood === "working" && "pet-scan", className)} aria-hidden>
      <ellipse cx="64" cy="129.4" rx="38" ry="3.6" className="fill-foreground/8" />
      <g className="cat-body">
        <path d={sittingBody} className="fill-brand" />
        <path d={sittingShade} fill={furDeep} fillOpacity=".3" />
        <path d={bib} fill={cream} />
        <path d={sittingStripes} fill="none" stroke={stripe} strokeOpacity=".45" strokeWidth="1.8" strokeLinecap="round" />
        <path d={haunchLines} fill="none" stroke={furDeep} strokeOpacity=".5" strokeWidth="1.4" strokeLinecap="round" />
        <ellipse cx="42.6" cy="126.6" rx="7.4" ry="2.9" fill={cream} />
        <ellipse cx="85.4" cy="126.6" rx="7.4" ry="2.9" fill={cream} />
        <path d="M64 93V121" stroke={furDeep} strokeOpacity=".35" strokeWidth="2.6" strokeLinecap="round" />
        <FrontLeg side="left" />
        <FrontLeg side="right" />
      </g>
      <Tail mood={mood} moving={moving} />
      <g className="cat-head">
        <g transform="translate(37.8 12.8) scale(0.82)">
          <PetFace watching />
        </g>
      </g>
    </svg>
  );
}

const walkLegs = {
  fore: {
    leg: "M119 80C118.6 92 120 104 121.4 114C121.8 117 121.8 119.4 121.6 121H131.6C131.4 118 131.6 114.6 132.2 110C133.4 100 134.4 90 133.6 80Z",
    paw: "M120.4 123.4C120.4 120.8 123.4 119.6 127 119.6C131.4 119.6 134.2 121 134.2 123.8C134.2 126.6 131.6 128 127.4 128C123.2 128 120.4 126.4 120.4 123.4Z",
    line: "",
  },
  hind: {
    leg: "M50 71C60.6 71.6 67.8 80 67.6 90.4C67.4 96.6 63.8 101.4 59 106C56.4 108.6 55.2 111.6 55.4 115.6L55.8 121.4H46.4L45.8 116.2C45.6 113.4 44.4 111.2 42.8 108.8C39 103 38.6 89.8 42 81C43.8 76.2 46.4 72.6 50 71Z",
    paw: "M45 123.4C45 120.8 48 119.6 51.6 119.6C56 119.6 58.8 121 58.8 123.8C58.8 126.6 56.2 128 52 128C47.8 128 45 126.4 45 123.4Z",
    line: "M56.8 73.4C63.6 76.6 67.8 83 67.6 90.4C67.4 96.6 63.8 101.4 59 106",
  },
};

function WalkLeg({ kind, far, phase }: { kind: "fore" | "hind"; far?: boolean; phase: number }) {
  const part = walkLegs[kind];
  return (
    <g transform={far ? `translate(${kind === "fore" ? -9 : 9} 0)` : undefined}>
      <g className="cat-leg" style={{ "--phase": phase } as CSSProperties}>
        {far ? <path d={part.leg} fill={furFar} /> : <path d={part.leg} className="fill-brand" />}
        <path d={part.paw} fill={far ? creamFar : cream} />
        {far || !part.line ? null : <path d={part.line} fill="none" stroke={furDeep} strokeOpacity=".4" strokeWidth="1.3" strokeLinecap="round" />}
      </g>
    </g>
  );
}

const walkTorso =
  "M46 72C50 68.4 54 66.8 60 66.4C76 65.4 92 66 104 66.2C112 66.4 117 67.6 121 66C125 64.4 127.6 60 129.6 55L141.6 57.6C142.6 64 142.2 72 141.4 79C140.4 88 137.6 95 131.6 99.2C125 102 116 101.4 108 101C96 100.6 84 100.4 76 98.6C70.4 97.4 66.4 96.6 62 97.6C55 99.2 47.6 98.2 43.6 92C40.4 87 40.6 77.4 46 72Z";
const walkChest = "M141.4 64C142.6 71 142.4 79.6 140.8 87C139.6 92.6 137 96.6 132.6 99C134.4 93 135.6 86.4 135.6 79.4C135.6 73.4 134.6 68.4 133 64Z";
const walkStripes =
  "M72 66C73.6 71 73 76 70 80M84 66C85.6 71 85 76 82 80M96 66.2C97.6 71 97 75.6 94.2 79.2M46.4 84.6C50.6 83.2 54.6 84.8 57 88.6";
const walkTail = "M45.4 74C33 71 24.6 61 25.4 48C26 39 31 32.6 38 31";

export function WalkCat({ className, facing = 1 }: { className?: string; facing?: 1 | -1 }) {
  return (
    <svg viewBox="0 0 176 132" overflow="visible" data-facing={facing === 1 ? "right" : "left"} className={cn("pet-cat walk-cat", className)} aria-hidden>
      <ellipse cx="90" cy="129" rx="54" ry="3.4" className="fill-foreground/8" />
      <g className="walk-body">
        <g className="walk-tail">
          <path d={walkTail} fill="none" className="stroke-brand" strokeWidth="7.2" strokeLinecap="round" />
        </g>
        <WalkLeg kind="hind" far phase={0.5} />
        <WalkLeg kind="fore" far phase={0.75} />
        <path d={walkTorso} className="fill-brand" />
        <path d={walkChest} fill={cream} />
        <path d={walkStripes} fill="none" stroke={stripe} strokeOpacity=".45" strokeWidth="2" strokeLinecap="round" />
        <WalkLeg kind="hind" phase={0} />
        <WalkLeg kind="fore" phase={0.25} />
        <g className="walk-head" transform="translate(109.4 23.4) scale(0.83)">
          <PetFace gaze="translate(2.2 0.4)" />
        </g>
      </g>
    </svg>
  );
}

const mound = "M40 127.8C34 127.8 30 122 31.6 114C34.6 98 52 84 80 81.6C108 79.4 132 86 141 101C146.6 110.6 145 122.4 136.6 127.8Z";
const moundShade = "M141 101C146.6 110.6 145 122.4 136.6 127.8H126C133 121 134 109 127.6 99.6C132.6 99.4 137.4 99.8 141 101Z";
const moundStripes = "M86 81.6C88.2 86.8 87.8 92 85 96.4M102 82.6C104.4 87.4 104.2 92.4 101.6 96.6M117 86.6C119.4 90.8 119.6 95.4 117.6 99.4";
const moundHaunch = "M112 127.6C104 124 101.6 113.4 107.6 106C113.6 98.8 126.4 98.6 133.6 104.8";
const sleepTail = "M140 121.6C132 129 104 130.6 80 130.2C62 130 50 128.4 44 124.8";

export function LoafCat({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 176 132" overflow="visible" className={cn("pet-cat loaf-cat", className)} aria-hidden>
      <ellipse cx="88" cy="129.2" rx="60" ry="3.4" className="fill-foreground/8" />
      <g className="cat-body">
        <path d={mound} className="fill-brand" />
        <path d={moundShade} fill={furDeep} fillOpacity=".3" />
        <path d={moundStripes} fill="none" stroke={stripe} strokeOpacity=".45" strokeWidth="2" strokeLinecap="round" />
        <path d={moundHaunch} fill="none" stroke={furDeep} strokeOpacity=".5" strokeWidth="1.6" strokeLinecap="round" />
        <ellipse cx="50" cy="123.6" rx="8" ry="4.4" fill={cream} />
        <ellipse cx="62.6" cy="125" rx="8" ry="4.2" fill={cream} />
      </g>
      <path d={sleepTail} fill="none" className="stroke-brand" strokeWidth="7.4" strokeLinecap="round" />
      <g transform="translate(28.8 70.8) rotate(-6 27.2 27.2) scale(0.85)">
        <PetFace sleeping />
      </g>
    </svg>
  );
}

const reducedQuery = "(prefers-reduced-motion: reduce)";

function subscribeReduced(change: () => void) {
  const query = window.matchMedia(reducedQuery);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

function useMoving() {
  return useSyncExternalStore(
    subscribeReduced,
    () => !window.matchMedia(reducedQuery).matches,
    () => false,
  );
}

function useGaze(svg: RefObject<SVGSVGElement | null>) {
  useEffect(() => {
    const node = svg.current;
    if (!node) return;
    let frame = 0;
    let target: { x: number; y: number } | undefined;
    let lastMove = 0;
    const aim = () => {
      frame = 0;
      if (!target) return;
      const eyes = node.querySelector(".pet-pupils")?.getBoundingClientRect() ?? node.getBoundingClientRect();
      const dx = target.x - (eyes.left + eyes.width / 2);
      const dy = target.y - (eyes.top + eyes.height / 2);
      const length = Math.hypot(dx, dy) || 1;
      const reach = Math.min(1, length / 220);
      node.style.setProperty("--look-x", `${((dx / length) * reach * 2.6).toFixed(2)}px`);
      node.style.setProperty("--look-y", `${((dy / length) * reach * 2.2).toFixed(2)}px`);
      node.style.setProperty("--tilt", `${(Math.max(-1, Math.min(1, dx / 520)) * 8).toFixed(2)}deg`);
    };
    const follow = (x: number, y: number) => {
      target = { x, y };
      if (!frame) frame = requestAnimationFrame(aim);
    };
    const move = (event: PointerEvent) => {
      lastMove = performance.now();
      follow(event.clientX, event.clientY);
    };
    const wander = window.setInterval(() => {
      if (performance.now() - lastMove < 4000 || document.hidden) return;
      const box = node.getBoundingClientRect();
      const side = Math.random() < 0.5 ? -1 : 1;
      follow(box.left + box.width / 2 + side * (120 + Math.random() * 240), box.top + box.height * (Math.random() < 0.6 ? 0.9 : -0.6));
    }, 3200);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
      window.clearInterval(wander);
      cancelAnimationFrame(frame);
    };
  }, [svg]);
}

type Mode = "sit" | "walk" | "sleep";

const spots = [0.36, 0.5, 0.68, 0.86];

function useDeskCat(cat: RefObject<HTMLSpanElement | null>, moving: boolean) {
  const [mode, setMode] = useState<Mode>("sit");
  const [facing, setFacing] = useState<1 | -1>(-1);
  const wake = useRef<() => void>(() => undefined);

  useEffect(() => {
    const node = cat.current;
    const desk = node?.parentElement;
    if (!node || !desk || !moving) return;
    let x = 0.86;
    let target = x;
    let frame = 0;
    let last = 0;
    let activity = performance.now();
    let pending = 0;
    let rest = 0;
    let settle = 0;
    let arrive = 0;
    let pointer: { x: number; y: number } | undefined;
    let current: Mode = "sit";
    const place = () => node.style.setProperty("--x", x.toFixed(4));
    const set = (next: Mode) => {
      if (current === next) return;
      current = next;
      setMode(next);
    };
    const step = (now: number) => {
      const width = desk.clientWidth || 1;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const reach = (88 / width) * dt;
      const delta = target - x;
      if (Math.abs(delta) <= reach) {
        x = target;
        place();
        frame = 0;
        set("sit");
        window.clearTimeout(arrive);
        arrive = window.setTimeout(play, 260);
        return;
      }
      x += Math.sign(delta) * reach;
      place();
      frame = requestAnimationFrame(step);
    };
    const floor = () => {
      const box = desk.getBoundingClientRect();
      let edge = 0;
      for (const item of desk.querySelectorAll("[data-prop]")) edge = Math.max(edge, item.getBoundingClientRect().right - box.left);
      return Math.min(0.6, (edge + node.offsetWidth / 2 + 6) / (box.width || 1));
    };
    const go = (to: number) => {
      const width = desk.clientWidth || 1;
      const next = Math.min(0.92, Math.max(floor(), to));
      if (Math.abs(next - x) * width < 56) return;
      target = next;
      setFacing(next > x ? 1 : -1);
      set("walk");
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
    };
    const play = () => {
      const now = performance.now();
      if (!pointer || current !== "sit" || now < rest) return;
      const box = node.getBoundingClientRect();
      const center = box.left + box.width / 2;
      if (Math.abs(pointer.x - center) > 56 || pointer.y > box.top + 6 || pointer.y < box.top - 120) return;
      rest = now + 1600;
      node.dataset.play = pointer.x < center ? "left" : "right";
      window.clearTimeout(settle);
      settle = window.setTimeout(() => delete node.dataset.play, 800);
    };
    const stir = () => {
      activity = performance.now();
      if (current === "sleep") set("sit");
    };
    const move = (event: PointerEvent) => {
      stir();
      window.clearTimeout(pending);
      pointer = { x: event.clientX, y: event.clientY };
      play();
      const box = desk.getBoundingClientRect();
      const near = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top - 200 && event.clientY <= box.bottom + 24;
      if (!near) return;
      const to = (event.clientX - box.left) / box.width;
      pending = window.setTimeout(() => go(to), 380);
    };
    const tick = window.setInterval(() => {
      if (document.hidden || current === "walk") return;
      const idle = performance.now() - activity;
      if (idle > 45000) set("sleep");
      else if (idle > 6000 && current === "sit" && Math.random() < 0.3) {
        const open = spots.filter((spot) => spot >= floor());
        go(open[Math.floor(Math.random() * open.length)] ?? 0.86);
      }
    }, 3000);
    wake.current = () => {
      stir();
      if (current === "walk") return;
      set("sit");
    };
    place();
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", move);
      window.clearInterval(tick);
      window.clearTimeout(pending);
      window.clearTimeout(settle);
      window.clearTimeout(arrive);
      delete node.dataset.play;
      cancelAnimationFrame(frame);
    };
  }, [cat, moving]);

  return { mode, facing, wake };
}

export function DeskCat({ className, style }: { className?: string; style?: CSSProperties }) {
  const cat = useRef<HTMLSpanElement>(null);
  const moving = useMoving();
  const { mode, facing, wake } = useDeskCat(cat, moving);
  const wide = "absolute bottom-0 left-1/2 w-[137.5%] max-w-none -translate-x-1/2";
  return (
    <span
      ref={cat}
      aria-hidden
      data-mode={mode}
      onPointerUp={() => {
        wake.current();
        cheer();
      }}
      style={style}
      className={cn("desk-cat absolute bottom-[calc(100%-0.55rem)] left-0 z-10 block w-20 cursor-pointer @xl/main:w-24", className)}
    >
      <span className="rise block">
        <span className="cat-land relative block">
          {mode === "walk" ? <WalkCat facing={facing} className={wide} /> : mode === "sleep" ? <LoafCat className={wide} /> : <PetCat className="w-full" />}
        </span>
      </span>
    </span>
  );
}
