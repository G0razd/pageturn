const EDGE_PX = 48;
const RELEASE_PX = 140;

export function isMiddleThird(x: number, width: number): boolean {
  return width > 0 && x >= width / 3 && x <= (width * 2) / 3;
}

export function revealOnPointer(y: number, height: number, shown: boolean): boolean {
  if (y <= EDGE_PX || y >= height - EDGE_PX) return true;
  if (shown && y > RELEASE_PX && y < height - RELEASE_PX) return false;
  return shown;
}
