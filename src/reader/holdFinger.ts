export function holdFinger(stage: HTMLElement, pointerId: number) {
  try {
    stage.setPointerCapture(pointerId);
  } catch {
    return;
  }
}
