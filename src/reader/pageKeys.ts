import { isTextField } from "./textField.ts";

export type PageStep = "next" | "prev";

type PageKeyEvent = Pick<
  KeyboardEvent,
  "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "defaultPrevented" | "target"
>;

const PRESSABLE = "button, a[href], summary";

const isPressable = (target: EventTarget | null) =>
  target instanceof Element && target.closest(PRESSABLE) !== null;

export function stepOfKey(key: string, shift = false): PageStep | null {
  switch (key) {
    case "ArrowRight":
    case "PageDown":
      return "next";
    case "ArrowLeft":
    case "PageUp":
      return "prev";
    case " ":
      return shift ? "prev" : "next";
    default:
      return null;
  }
}

export function pageStep(event: PageKeyEvent): PageStep | null {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return null;
  if (isTextField(event.target) || (event.key === " " && isPressable(event.target))) return null;
  return stepOfKey(event.key, event.shiftKey);
}
