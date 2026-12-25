import { isTextField } from "./textField.ts";

export type PageStep = "next" | "prev";

type KeyPress = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;
type PageKeyEvent = KeyPress & Pick<KeyboardEvent, "defaultPrevented" | "target">;

const PRESSABLE = "button, a[href], summary";
const SCROLLABLE = 'aside, [role="dialog"]';

const isIn = (target: EventTarget | null, selector: string) =>
  target instanceof Element && target.closest(selector) !== null;

export function keyStep({ key, ctrlKey, metaKey, altKey, shiftKey }: KeyPress): PageStep | null {
  if (ctrlKey || metaKey || altKey) return null;
  switch (key) {
    case "ArrowRight":
    case "PageDown":
      return "next";
    case "ArrowLeft":
    case "PageUp":
      return "prev";
    case " ":
      return shiftKey ? "prev" : "next";
    default:
      return null;
  }
}

export function pageStep(event: PageKeyEvent): PageStep | null {
  const { key, target } = event;
  if (event.defaultPrevented || isTextField(target)) return null;
  if (key === " " && isIn(target, PRESSABLE)) return null;
  if (!key.startsWith("Arrow") && isIn(target, SCROLLABLE)) return null;
  return keyStep(event);
}
