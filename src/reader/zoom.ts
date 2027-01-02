const ENLARGED_SCALE = 1.05;

export const zoomScale = (): number => window.visualViewport?.scale ?? 1;

export const isEnlarged = (scale: number): boolean => scale > ENLARGED_SCALE;

export const mayTurn = (touch: boolean, scale: number): boolean => !touch || !isEnlarged(scale);
