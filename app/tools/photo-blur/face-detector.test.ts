import { describe, expect, it } from "vitest";
import { decodeYuNetOutputs, nmsFaces, rgbaToYuNetInput, YUNET_INPUT_SIZE } from "./face-detector";

describe("photo-blur YuNet face detector math", () => {
  it("converts RGBA pixels into NCHW BGR float32 tensor", () => {
    // 2x2 image: pixel 0 = (R=10, G=20, B=30), pixel 1 = (R=40, G=50, B=60)
    const rgba = new Uint8ClampedArray([
      10, 20, 30, 255,
      40, 50, 60, 255,
      70, 80, 90, 255,
      100, 110, 120, 255,
    ]);
    const nchw = rgbaToYuNetInput(rgba, 2);
    expect(nchw.length).toBe(12);
    // B plane
    expect(Array.from(nchw.slice(0, 4))).toEqual([30, 60, 90, 120]);
    // G plane
    expect(Array.from(nchw.slice(4, 8))).toEqual([20, 50, 80, 110]);
    // R plane
    expect(Array.from(nchw.slice(8, 12))).toEqual([10, 40, 70, 100]);
  });

  it("decodes YuNet stride outputs and rescales boxes back to original image space", () => {
    const grid32 = YUNET_INPUT_SIZE / 32; // 20
    const cls32 = new Float32Array(grid32 * grid32);
    const obj32 = new Float32Array(grid32 * grid32);
    const bbox32 = new Float32Array(grid32 * grid32 * 4);

    // Put a high-confidence face centered at grid cell (r=5, c=10) -> (320, 160) in 640x640 space
    const idx = 5 * grid32 + 10;
    cls32[idx] = 0.9;
    obj32[idx] = 0.9;
    bbox32[idx * 4 + 0] = 0; // dx = 0 -> cx = 10 * 32 = 320
    bbox32[idx * 4 + 1] = 0; // dy = 0 -> cy = 5 * 32 = 160
    bbox32[idx * 4 + 2] = Math.log(4); // w = 4 * 32 = 128
    bbox32[idx * 4 + 3] = Math.log(4); // h = 4 * 32 = 128

    // Original image 1280x960 -> scale = 640 / 1280 = 0.5
    const faces = decodeYuNetOutputs(
      { cls_32: { data: cls32 }, obj_32: { data: obj32 }, bbox_32: { data: bbox32 } },
      { scale: 0.5, origWidth: 1280, origHeight: 960 },
    );

    expect(faces).toHaveLength(1);
    expect(Math.round(faces[0].x)).toBe(512); // (320 - 64) * 2
    expect(Math.round(faces[0].y)).toBe(192); // (160 - 64) * 2
    expect(Math.round(faces[0].width)).toBe(256); // 128 * 2
    expect(Math.round(faces[0].height)).toBe(256);
    expect(faces[0].score).toBeCloseTo(0.9, 4);
  });

  it("suppresses overlapping detections via NMS while preserving distinct faces", () => {
    const kept = nmsFaces(
      [
        { x: 100, y: 100, width: 80, height: 80, score: 0.95 },
        { x: 106, y: 104, width: 80, height: 80, score: 0.85 },
        { x: 320, y: 120, width: 70, height: 70, score: 0.91 },
      ],
      0.3,
    );
    expect(kept).toHaveLength(2);
    expect(kept[0].score).toBe(0.95);
    expect(kept[1].score).toBe(0.91);
  });
});
