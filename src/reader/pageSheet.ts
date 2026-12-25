export function createPageSheet(unit: number) {
  const sheet = document.createElement("div");
  sheet.className = "pt-pdf-sheet";
  const canvas = document.createElement("canvas");
  canvas.className = "pt-pdf-canvas";
  const textLayer = document.createElement("div");
  textLayer.className = "textLayer";
  textLayer.dataset.unit = String(unit);
  sheet.append(canvas, textLayer);
  return { sheet, canvas, textLayer };
}
