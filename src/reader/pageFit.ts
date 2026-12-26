export interface Box {
  width: number;
  height: number;
}

export interface PlacedBox extends Box {
  left: number;
  top: number;
}

const ROUNDING_PX = 2;

export function fitPage(aspect: number, box: Box): PlacedBox {
  const filled = { ...box, left: 0, top: 0 };
  if (!(aspect > 0 && Number.isFinite(aspect))) return filled;
  const width = Math.min(box.width, box.height * aspect);
  const height = width / aspect;
  if (box.width - width <= ROUNDING_PX && box.height - height <= ROUNDING_PX) return filled;
  return {
    width: Math.round(width),
    height: Math.round(height),
    left: Math.round((box.width - width) / 2),
    top: Math.round((box.height - height) / 2),
  };
}
