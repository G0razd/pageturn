const SAVE_DELAY_MS = 600;

export interface PositionSaver<Position> {
  report(position: Position): void;
  flush(): void;
  drop(): void;
}

export function positionSaver<Position>(save: (position: Position) => void): PositionSaver<Position> {
  let pending: { position: Position } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    clearTimeout(timer);
    const last = pending;
    pending = null;
    if (last) save(last.position);
  };
  return {
    report(position) {
      pending = { position };
      clearTimeout(timer);
      timer = setTimeout(flush, SAVE_DELAY_MS);
    },
    flush,
    drop() {
      clearTimeout(timer);
      pending = null;
    },
  };
}
