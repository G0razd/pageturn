// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { keyStep, pageStep } from "../src/reader/pageKeys.ts";

function press(key: string, html = "<main></main>", init: KeyboardEventInit = {}, handled = false) {
  document.body.innerHTML = html;
  const target = document.body.querySelector("[data-focus]") ?? document.body;
  let step: ReturnType<typeof pageStep> = null;
  const listen = (event: KeyboardEvent) => {
    step = pageStep(event);
  };
  const handle = (event: Event) => event.preventDefault();
  if (handled) target.addEventListener("keydown", handle);
  window.addEventListener("keydown", listen);
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
  window.removeEventListener("keydown", listen);
  target.removeEventListener("keydown", handle);
  return step;
}

describe("pageStep", () => {
  it.each([
    ["ArrowRight", "next"],
    ["PageDown", "next"],
    [" ", "next"],
    ["ArrowLeft", "prev"],
    ["PageUp", "prev"],
  ])("moves with %j", (key, step) => {
    expect(press(key)).toBe(step);
  });

  it("goes back with Shift and Space", () => {
    expect(press(" ", undefined, { shiftKey: true })).toBe("prev");
  });

  it("leaves other keys and shortcuts to the browser", () => {
    expect(press("ArrowDown")).toBeNull();
    expect(press("ArrowLeft", undefined, { altKey: true })).toBeNull();
    expect(press("ArrowRight", undefined, { ctrlKey: true })).toBeNull();
    expect(press("ArrowRight", undefined, { metaKey: true })).toBeNull();
  });

  it.each([
    '<input data-focus type="text">',
    '<input data-focus type="range">',
    "<select data-focus></select>",
  ])("leaves the arrows to %s", (field) => {
    expect(press("ArrowRight", field)).toBeNull();
  });

  it("does nothing more when the settings tabs took the key", () => {
    expect(press("ArrowRight", '<button data-focus role="tab"></button>', {}, true)).toBeNull();
  });

  it("lets an open drawer scroll with Page Down and Space", () => {
    const drawer = '<aside><div data-focus tabindex="-1"></div></aside>';
    const sheet = '<div role="dialog"><div data-focus tabindex="-1"></div></div>';
    expect(press("PageDown", sheet)).toBeNull();
    expect(press("PageDown", drawer)).toBeNull();
    expect(press(" ", drawer)).toBeNull();
    expect(press("ArrowRight", drawer)).toBe("next");
  });

  it("lets Space press the focused button or link but keeps the arrows", () => {
    expect(press(" ", "<button data-focus></button>")).toBeNull();
    expect(press(" ", '<a data-focus href="#c1"></a>')).toBeNull();
    expect(press("ArrowRight", "<button data-focus></button>")).toBe("next");
  });
});

describe("keyStep", () => {
  const plain = { ctrlKey: false, metaKey: false, altKey: false, shiftKey: false };

  it("leaves Alt and the left arrow, the browser's Back, alone on the page slider", () => {
    expect(keyStep({ ...plain, key: "ArrowLeft" })).toBe("prev");
    expect(keyStep({ ...plain, key: "ArrowLeft", altKey: true })).toBeNull();
    expect(keyStep({ ...plain, key: "Home" })).toBeNull();
  });
});
