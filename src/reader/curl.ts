export interface Point {
  x: number;
  y: number;
}

export interface CurlSize {
  width: number;
  height: number;
}

export type Matrix = [number, number, number, number, number, number];

export interface CurlGeometry {
  progress: number;
  front: Point[];
  folded: Point[];
  reflect: Matrix;
  fold: { point: Point; normal: Point } | null;
}

export interface FaceFrame {
  mirror: boolean;
  origin: number;
}

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export function restCorner(turned: boolean, cornerY: number, size: CurlSize): Point {
  return { x: turned ? -size.width : size.width, y: cornerY };
}

export function curlStart(spread: boolean, forward: boolean, cornerY: number, size: CurlSize): Point {
  return { x: spread || forward ? size.width : 0, y: cornerY };
}

export function curlTravel(corner: Point, start: Point, size: CurlSize): number {
  const span = start.x + size.width;
  if (span <= 0) return 0;
  return Math.max(0, Math.min(1, (start.x - corner.x) / span));
}

export function cornerYFor(pointerY: number, size: CurlSize): number {
  return pointerY < size.height / 2 ? 0 : size.height;
}

export function clampCorner(point: Point, cornerY: number, size: CurlSize): Point {
  const { width, height } = size;
  const near = limitTo(point, { x: 0, y: cornerY }, width);
  return limitTo(near, { x: 0, y: height - cornerY }, Math.hypot(width, height));
}

function limitTo(point: Point, center: Point, radius: number): Point {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const distance = Math.hypot(dx, dy);
  if (distance <= radius || distance === 0) return point;
  return { x: center.x + (dx * radius) / distance, y: center.y + (dy * radius) / distance };
}

export function curlProgress(corner: Point, size: CurlSize): number {
  return Math.max(0, Math.min(1, (size.width - corner.x) / (2 * size.width)));
}

export function curlGeometry(corner: Point, cornerY: number, size: CurlSize): CurlGeometry {
  const { width, height } = size;
  const rect: Point[] = [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ];
  const rest = { x: width, y: cornerY };
  const dx = rest.x - corner.x;
  const dy = rest.y - corner.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.5) return { progress: 0, front: rect, folded: [], reflect: IDENTITY, fold: null };
  const normal = { x: dx / length, y: dy / length };
  const middle = { x: (rest.x + corner.x) / 2, y: (rest.y + corner.y) / 2 };
  const side = (point: Point) => (point.x - middle.x) * normal.x + (point.y - middle.y) * normal.y;
  const front = clipPolygon(rect, (point) => -side(point));
  const folded = clipPolygon(rect, side);
  const reach = 2 * (middle.x * normal.x + middle.y * normal.y);
  const reflect: Matrix = [
    1 - 2 * normal.x * normal.x,
    -2 * normal.x * normal.y,
    -2 * normal.x * normal.y,
    1 - 2 * normal.y * normal.y,
    reach * normal.x,
    reach * normal.y,
  ];
  return { progress: curlProgress(corner, size), front, folded, reflect, fold: { point: middle, normal } };
}

export function frontToLocal(frame: FaceFrame): Matrix {
  const sx = frame.mirror ? -1 : 1;
  return [sx, 0, 0, 1, -frame.origin, 0];
}

export function backToLocal(frame: FaceFrame): Matrix {
  const sx = frame.mirror ? -1 : 1;
  return [-sx, 0, 0, 1, -frame.origin, 0];
}

export function backTransform(reflect: Matrix, frame: FaceFrame): Matrix {
  const sx = frame.mirror ? -1 : 1;
  const fromLocal: Matrix = [-sx, 0, 0, 1, -sx * frame.origin, 0];
  const toLeaf: Matrix = [sx, 0, 0, 1, -frame.origin, 0];
  return compose(toLeaf, compose(reflect, fromLocal));
}

function compose(outer: Matrix, inner: Matrix): Matrix {
  const [a1, b1, c1, d1, e1, f1] = outer;
  const [a2, b2, c2, d2, e2, f2] = inner;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

export function mapDirection(matrix: Matrix, direction: Point): Point {
  const [a, b, c, d] = matrix;
  return { x: a * direction.x + c * direction.y, y: b * direction.x + d * direction.y };
}

function clipPolygon(polygon: Point[], inside: (point: Point) => number): Point[] {
  const result: Point[] = [];
  for (let index = 0; index < polygon.length; index++) {
    const current = polygon[index]!;
    const next = polygon[(index + 1) % polygon.length]!;
    const a = inside(current);
    const b = inside(next);
    if (a >= 0) result.push(current);
    if (a >= 0 !== b >= 0) {
      const t = a / (a - b);
      result.push({ x: current.x + (next.x - current.x) * t, y: current.y + (next.y - current.y) * t });
    }
  }
  return result;
}

export function applyMatrix(matrix: Matrix, point: Point): Point {
  const [a, b, c, d, e, f] = matrix;
  return { x: a * point.x + c * point.y + e, y: b * point.x + d * point.y + f };
}

export function arcCorner(from: Point, to: Point, t: number, size: CurlSize): Point {
  const lift = Math.sin(Math.PI * t) * size.height * 0.16;
  const down = from.y > size.height / 2 ? -1 : 1;
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t + down * lift };
}

export function foldGradient(
  fold: Point,
  direction: Point,
  size: CurlSize,
  stops: { color: string; at: number }[],
): string {
  const angle = (Math.atan2(direction.x, -direction.y) * 180) / Math.PI;
  const span = Math.abs(size.width * direction.x) + Math.abs(size.height * direction.y);
  if (span === 0) return "none";
  const offset =
    ((fold.x - size.width / 2) * direction.x + (fold.y - size.height / 2) * direction.y) / span + 0.5;
  const list = stops.map((stop) => `${stop.color} ${round((offset + stop.at / span) * 100)}%`);
  return `linear-gradient(${round(angle)}deg, ${list.join(", ")})`;
}

export function polygonCss(points: Point[]): string {
  if (points.length < 3) return "polygon(0 0, 0 0, 0 0)";
  return `polygon(${points.map((point) => `${round(point.x)}px ${round(point.y)}px`).join(", ")})`;
}

export function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
