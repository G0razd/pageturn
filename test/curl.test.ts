import { describe, expect, it } from "vitest";
import {
  applyMatrix,
  arcCorner,
  backToLocal,
  backTransform,
  clampCorner,
  cornerYFor,
  curlGeometry,
  curlProgress,
  curlStart,
  curlTravel,
  foldGradient,
  frontToLocal,
  polygonCss,
  restCorner,
} from "../src/reader/curl.ts";

const size = { width: 300, height: 400 };

const area = (points: { x: number; y: number }[]) =>
  Math.abs(
    points.reduce((sum, point, index) => {
      const next = points[(index + 1) % points.length]!;
      return sum + point.x * next.y - next.x * point.y;
    }, 0) / 2,
  );

const close = (point: { x: number; y: number }, x: number, y: number) => {
  expect(point.x).toBeCloseTo(x, 6);
  expect(point.y).toBeCloseTo(y, 6);
};

describe("curl corner", () => {
  it("rests on the outer corner and lands on the other side", () => {
    expect(restCorner(false, 400, size)).toEqual({ x: 300, y: 400 });
    expect(restCorner(true, 0, size)).toEqual({ x: -300, y: 0 });
  });

  it("grabs the top corner in the top half", () => {
    expect(cornerYFor(150, size)).toBe(0);
    expect(cornerYFor(250, size)).toBe(400);
  });

  it("keeps the corner within a page width of the spine", () => {
    close(clampCorner({ x: -900, y: 400 }, 400, size), -300, 400);
    close(clampCorner({ x: 0, y: -500 }, 0, size), 0, -100);
    expect(clampCorner({ x: 100, y: 380 }, 400, size)).toEqual({ x: 100, y: 380 });
  });

  it("measures progress from the rest corner to the far side", () => {
    expect(curlProgress({ x: 300, y: 400 }, size)).toBe(0);
    expect(curlProgress({ x: 0, y: 400 }, size)).toBe(0.5);
    expect(curlProgress({ x: -300, y: 400 }, size)).toBe(1);
    expect(curlProgress({ x: -600, y: 400 }, size)).toBe(1);
  });

  it("starts a single page turned back at the spine, every other turn at the outer corner", () => {
    expect(curlStart(false, false, 400, size)).toEqual({ x: 0, y: 400 });
    expect(curlStart(false, true, 400, size)).toEqual({ x: 300, y: 400 });
    expect(curlStart(true, false, 0, size)).toEqual({ x: 300, y: 0 });
  });

  it("measures the travel from where the turn started", () => {
    const spine = { x: 0, y: 400 };
    expect(curlTravel({ x: 0, y: 400 }, spine, size)).toBe(0);
    expect(curlTravel({ x: -150, y: 400 }, spine, size)).toBe(0.5);
    expect(curlTravel({ x: -300, y: 400 }, spine, size)).toBe(1);
    expect(curlTravel({ x: 0, y: 400 }, { x: 300, y: 400 }, size)).toBe(0.5);
    expect(curlTravel({ x: 100, y: 400 }, spine, size)).toBe(0);
  });

  it("lifts the corner on the way over", () => {
    const from = restCorner(false, 400, size);
    const to = restCorner(true, 400, size);
    expect(arcCorner(from, to, 0, size)).toEqual(from);
    close(arcCorner(from, to, 1, size), -300, 400);
    expect(arcCorner(from, to, 0.5, size).y).toBeCloseTo(336, 6);
    expect(arcCorner(restCorner(false, 0, size), restCorner(true, 0, size), 0.5, size).y).toBeCloseTo(64, 6);
  });
});

describe("curlGeometry", () => {
  it("shows the whole page at rest", () => {
    const geometry = curlGeometry({ x: 300, y: 400 }, 400, size);
    expect(area(geometry.front)).toBe(120000);
    expect(geometry.folded).toEqual([]);
    expect(geometry.fold).toBeNull();
  });

  it("folds half the page when the corner reaches the spine", () => {
    const geometry = curlGeometry({ x: 0, y: 400 }, 400, size);
    expect(area(geometry.front)).toBeCloseTo(60000, 6);
    expect(area(geometry.folded)).toBeCloseTo(60000, 6);
    expect(Math.max(...geometry.front.map((point) => point.x))).toBeCloseTo(150, 6);
    close(applyMatrix(geometry.reflect, { x: 300, y: 400 }), 0, 400);
  });

  it("folds a small triangle for a corner peel", () => {
    const geometry = curlGeometry({ x: 260, y: 360 }, 400, size);
    expect(geometry.folded).toHaveLength(3);
    expect(area(geometry.folded)).toBeCloseTo(800, 6);
    close(applyMatrix(geometry.reflect, { x: 300, y: 400 }), 260, 360);
  });

  it("lays the leaf flat on the other side at the end", () => {
    const geometry = curlGeometry({ x: -300, y: 400 }, 400, size);
    expect(area(geometry.front)).toBeCloseTo(0, 6);
    expect(area(geometry.folded)).toBeCloseTo(120000, 6);
  });
});

describe("curl faces", () => {
  it("puts the back of a forward leaf where the left page lies", () => {
    const frame = { mirror: false, origin: -300 };
    const landed = backTransform(curlGeometry({ x: -300, y: 400 }, 400, size).reflect, frame);
    close(applyMatrix(landed, { x: 0, y: 0 }), 0, 0);
    close(applyMatrix(landed, { x: 300, y: 400 }), 300, 400);
    close(applyMatrix(backToLocal(frame), { x: 300, y: 400 }), 0, 400);
  });

  it("puts the back of a backward leaf where the right page lies", () => {
    const frame = { mirror: true, origin: 0 };
    const landed = backTransform(curlGeometry({ x: -300, y: 400 }, 400, size).reflect, frame);
    close(applyMatrix(landed, { x: 0, y: 0 }), 0, 0);
    close(applyMatrix(landed, { x: 300, y: 400 }), 300, 400);
    close(applyMatrix(frontToLocal({ mirror: true, origin: -300 }), { x: 300, y: 400 }), 0, 400);
  });

  it("shows the corner of the back face at the dragged corner", () => {
    const frame = { mirror: false, origin: -300 };
    const geometry = curlGeometry({ x: 0, y: 400 }, 400, size);
    const local = applyMatrix(backToLocal(frame), { x: 300, y: 400 });
    close(applyMatrix(backTransform(geometry.reflect, frame), local), 300, 400);
  });
});

describe("css helpers", () => {
  it("draws a gradient across the fold", () => {
    expect(
      foldGradient({ x: 150, y: 200 }, { x: 1, y: 0 }, size, [
        { color: "black", at: 0 },
        { color: "white", at: 30 },
      ]),
    ).toBe("linear-gradient(90deg, black 50%, white 60%)");
  });

  it("writes an empty clip for a degenerate polygon", () => {
    expect(polygonCss([{ x: 0, y: 0 }])).toBe("polygon(0 0, 0 0, 0 0)");
    expect(
      polygonCss([
        { x: 0, y: 0 },
        { x: 10.123, y: 0 },
        { x: 0, y: 5 },
      ]),
    ).toBe("polygon(0px 0px, 10.12px 0px, 0px 5px)");
  });
});
