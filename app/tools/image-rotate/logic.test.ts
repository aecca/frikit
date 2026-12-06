import { describe, expect, it } from "vitest";
import {
  canvasTransform,
  cssTransform,
  isUpright,
  type Orientation,
  orientationKey,
  orientedSize,
  outputFormat,
  outputName,
  type Step,
  turn,
  upright,
} from "./logic";

const apply = (steps: Step[], start: Orientation = upright) => steps.reduce(turn, start);

describe("turn", () => {
  it("comes back to the original after a full turn or the same flip twice", () => {
    expect(apply(["right", "right", "right", "right"])).toEqual(upright);
    expect(apply(["left", "right"])).toEqual(upright);
    expect(apply(["horizontal", "horizontal"])).toEqual(upright);
    expect(apply(["vertical", "vertical"])).toEqual(upright);
    expect(apply(["right", "horizontal", "right", "horizontal"])).toEqual(upright);
  });

  it("turns two flips into half a turn", () => {
    expect(apply(["horizontal", "vertical"])).toEqual({ angle: 180, mirrored: false });
    expect(apply(["right", "right"])).toEqual({ angle: 180, mirrored: false });
  });

  it("flips what is on screen, so the order matters", () => {
    expect(apply(["right", "horizontal"])).toEqual({ angle: 270, mirrored: true });
    expect(apply(["horizontal", "right"])).toEqual({ angle: 90, mirrored: true });
    expect(apply(["right", "vertical"])).toEqual({ angle: 90, mirrored: true });
  });

  it("reaches exactly the 8 possible orientations", () => {
    const seen = new Map([[orientationKey(upright), upright]]);
    const queue = [upright];
    for (const current of queue) {
      for (const step of ["left", "right", "horizontal", "vertical"] as const) {
        const next = turn(current, step);
        if (!seen.has(orientationKey(next))) {
          seen.set(orientationKey(next), next);
          queue.push(next);
        }
      }
    }
    expect([...seen.keys()].sort()).toEqual(["0", "0m", "180", "180m", "270", "270m", "90", "90m"]);
    expect([...seen.values()].filter(isUpright)).toEqual([upright]);
  });
});

describe("orientedSize", () => {
  it("swaps width and height on quarter turns only", () => {
    const size = { width: 4032, height: 3024 };
    expect(orientedSize(size, { angle: 90, mirrored: false })).toEqual({ width: 3024, height: 4032 });
    expect(orientedSize(size, { angle: 270, mirrored: true })).toEqual({ width: 3024, height: 4032 });
    expect(orientedSize(size, { angle: 180, mirrored: false })).toEqual(size);
    expect(orientedSize(size, { angle: 0, mirrored: true })).toEqual(size);
  });
});

describe("cssTransform", () => {
  it("mirrors first and then rotates, like the canvas", () => {
    expect(cssTransform(upright)).toBe("");
    expect(cssTransform({ angle: 90, mirrored: false })).toBe("rotate(90deg)");
    expect(cssTransform({ angle: 0, mirrored: true })).toBe("scaleX(-1)");
    expect(cssTransform({ angle: 270, mirrored: true })).toBe("rotate(270deg) scaleX(-1)");
  });
});

describe("canvasTransform", () => {
  const width = 4;
  const height = 2;
  const topLeft = [0.5, 0.5];
  const topRight = [3.5, 0.5];
  const place = (orientation: Orientation, [x, y]: number[]) => {
    const { a, b, c, d, e, f } = canvasTransform(orientation, width, height);
    return [a * x + c * y + e, b * x + d * y + f];
  };

  it.each([
    { orientation: { angle: 0, mirrored: false }, left: [0.5, 0.5], right: [3.5, 0.5] },
    { orientation: { angle: 90, mirrored: false }, left: [1.5, 0.5], right: [1.5, 3.5] },
    { orientation: { angle: 180, mirrored: false }, left: [3.5, 1.5], right: [0.5, 1.5] },
    { orientation: { angle: 270, mirrored: false }, left: [0.5, 3.5], right: [0.5, 0.5] },
    { orientation: { angle: 0, mirrored: true }, left: [3.5, 0.5], right: [0.5, 0.5] },
    { orientation: { angle: 90, mirrored: true }, left: [1.5, 3.5], right: [1.5, 0.5] },
    { orientation: { angle: 180, mirrored: true }, left: [0.5, 1.5], right: [3.5, 1.5] },
    { orientation: { angle: 270, mirrored: true }, left: [0.5, 0.5], right: [0.5, 3.5] },
  ] satisfies { orientation: Orientation; left: number[]; right: number[] }[])(
    "puts the top corners where $orientation.angle° and mirrored $orientation.mirrored say",
    ({ orientation, left, right }) => {
      expect(place(orientation, topLeft)).toEqual(left);
      expect(place(orientation, topRight)).toEqual(right);
    },
  );

  it("keeps the whole image inside the canvas", () => {
    for (const angle of [0, 90, 180, 270] as const) {
      for (const mirrored of [false, true]) {
        const orientation = { angle, mirrored };
        const size = orientedSize({ width, height }, orientation);
        const corners = [
          [0, 0],
          [width, 0],
          [0, height],
          [width, height],
        ].map((corner) => place(orientation, corner));
        expect(Math.min(...corners.map(([x]) => x))).toBe(0);
        expect(Math.min(...corners.map(([, y]) => y))).toBe(0);
        expect(Math.max(...corners.map(([x]) => x))).toBe(size.width);
        expect(Math.max(...corners.map(([, y]) => y))).toBe(size.height);
      }
    }
  });

  it("uses exact whole numbers, so pixels land on pixels", () => {
    for (const angle of [0, 90, 180, 270] as const) {
      for (const mirrored of [false, true]) {
        for (const value of Object.values(canvasTransform({ angle, mirrored }, 4032, 3024))) {
          expect(Number.isInteger(value)).toBe(true);
          expect(Object.is(value, -0)).toBe(false);
        }
      }
    }
  });
});

describe("output", () => {
  it("keeps the format the browser can write and uses JPG for the rest", () => {
    expect(outputFormat("image/png", "captura.png")).toBe("png");
    expect(outputFormat("image/webp", "foto.webp")).toBe("webp");
    expect(outputFormat("image/gif", "animacion.gif")).toBe("jpeg");
  });

  it("keeps the name unless the format changes", () => {
    expect(outputName("IMG_1234.JPG", "jpeg")).toBe("IMG_1234.JPG");
    expect(outputName("captura.png", "png")).toBe("captura.png");
    expect(outputName("animacion.gif", "jpeg")).toBe("animacion.jpg");
  });
});
