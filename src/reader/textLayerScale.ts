export function textLayerScale(pageWidth: number, cssWidth: number): number {
  return pageWidth > 0 ? cssWidth / pageWidth : 1;
}
