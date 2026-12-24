const TEXT_FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

export const isTextField = (target: EventTarget | null) =>
  target instanceof Element && target.closest(TEXT_FIELD) !== null;
