import {
  applyMatrix,
  arcCorner,
  backToLocal,
  backTransform,
  clampCorner,
  curlGeometry,
  easeInOut,
  foldGradient,
  frontToLocal,
  mapDirection,
  polygonCss,
  type CurlSize,
  type FaceFrame,
  type Matrix,
  type Point,
} from "./curl.ts";

export interface CurlLayer {
  wrap: HTMLElement;
  shade: HTMLElement;
  origin: number;
}

export interface CurlLayers {
  mirror: boolean;
  front: CurlLayer | null;
  back: CurlLayer | null;
  revealed: CurlLayer | null;
  covered: CurlLayer | null;
}

const CLEAR = "rgba(0, 0, 0, 0)";

export class CurlTurn {
  readonly cornerY: number;
  private readonly layers: CurlLayers;
  private readonly size: CurlSize;
  private frame = 0;
  private settleAnimation: ((done: boolean) => void) | null = null;
  corner: Point;

  constructor(layers: CurlLayers, size: CurlSize, corner: Point, cornerY: number) {
    this.layers = layers;
    this.size = size;
    this.cornerY = cornerY;
    this.corner = corner;
    for (const layer of this.all()) layer.wrap.style.transformOrigin = "0 0";
    this.set(corner);
  }

  set(point: Point) {
    const corner = clampCorner(point, this.cornerY, this.size);
    this.corner = corner;
    const geometry = curlGeometry(corner, this.cornerY, this.size);
    const { mirror, front, back, revealed, covered } = this.layers;
    const { width } = this.size;
    const fold = geometry.fold;
    const depth = Math.hypot(width - corner.x, this.cornerY - corner.y) / 2;
    const frame = (layer: CurlLayer): FaceFrame => ({ mirror, origin: layer.origin });
    if (front) {
      const local = frontToLocal(frame(front));
      front.wrap.style.clipPath = polygonCss(geometry.front.map((point) => applyMatrix(local, point)));
      this.shade(front, local, fold, -1, [
        { color: "rgba(0, 0, 0, 0.16)", at: 0 },
        { color: CLEAR, at: Math.min(depth, width * 0.12) },
      ]);
    }
    if (back) {
      const local = backToLocal(frame(back));
      const [a, b, c, d, e, f] = backTransform(geometry.reflect, frame(back));
      back.wrap.style.transform = `matrix(${a}, ${b}, ${c}, ${d}, ${e}, ${f})`;
      back.wrap.style.clipPath = polygonCss(geometry.folded.map((point) => applyMatrix(local, point)));
      this.shade(back, local, fold, 1, [
        { color: "rgba(0, 0, 0, 0.3)", at: 0 },
        { color: "rgba(0, 0, 0, 0.06)", at: depth * 0.45 },
        { color: "rgba(255, 255, 255, 0.08)", at: Math.max(depth, 1) },
      ]);
    }
    if (revealed) {
      this.shade(revealed, frontToLocal(frame(revealed)), fold, 1, [
        { color: "rgba(0, 0, 0, 0.42)", at: 0 },
        { color: CLEAR, at: Math.max(12, Math.min(depth, width * 0.35)) },
      ]);
    }
    if (covered) {
      covered.shade.style.background = "";
      covered.shade.style.opacity = String(geometry.progress * 0.3);
    }
  }

  animate(to: Point, ms: number, path: "arc" | "line"): Promise<boolean> {
    this.stop();
    const from = this.corner;
    return new Promise((resolve) => {
      this.settleAnimation = resolve;
      let start = 0;
      const tick = (now: number) => {
        if (!start) start = now;
        const t = ms > 0 ? Math.min(1, (now - start) / ms) : 1;
        const eased = easeInOut(t);
        this.set(
          path === "arc"
            ? arcCorner(from, to, eased, this.size)
            : { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased },
        );
        if (t < 1) {
          this.frame = requestAnimationFrame(tick);
          return;
        }
        this.frame = 0;
        this.settleAnimation = null;
        resolve(true);
      };
      this.frame = requestAnimationFrame(tick);
    });
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    const settle = this.settleAnimation;
    this.settleAnimation = null;
    settle?.(false);
  }

  dispose() {
    this.stop();
    for (const layer of this.all()) {
      layer.wrap.style.removeProperty("clip-path");
      layer.wrap.style.removeProperty("transform");
      layer.wrap.style.removeProperty("transform-origin");
      layer.shade.style.removeProperty("opacity");
      layer.shade.style.removeProperty("background");
    }
  }

  private shade(
    layer: CurlLayer,
    local: Matrix,
    fold: { point: Point; normal: Point } | null,
    toward: 1 | -1,
    stops: { color: string; at: number }[],
  ) {
    layer.shade.style.opacity = "1";
    if (!fold) {
      layer.shade.style.background = "none";
      return;
    }
    const direction = mapDirection(local, { x: fold.normal.x * toward, y: fold.normal.y * toward });
    layer.shade.style.background = foldGradient(applyMatrix(local, fold.point), direction, this.size, stops);
  }

  private all(): CurlLayer[] {
    const { front, back, revealed, covered } = this.layers;
    return [front, back, revealed, covered].filter((layer): layer is CurlLayer => layer !== null);
  }
}
