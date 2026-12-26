// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BookEngine } from "../src/reader/bookEngine.ts";

let engine: BookEngine;
let host: HTMLElement;
let focus = false;
const onFlip = vi.fn<(index: number) => void>();

beforeEach(() => {
  focus = false;
  host = document.createElement("div");
  document.body.append(host);
  engine = new BookEngine(host, {
    source: { count: 12, width: 300, height: 400, spread: true, startPage: 4, fill: () => undefined },
    turnStyle: () => "none",
    window: () => ({ behind: 0, ahead: 0, keep: 4 }),
    light: () => true,
    focus: () => focus,
    parallax: false,
    onFlip,
    onPageClick: () => undefined,
  });
  host.querySelector(".book3d-pages")!.getBoundingClientRect = () => new DOMRect(0, 0, 600, 400);
  onFlip.mockClear();
});

afterEach(() => {
  engine.destroy();
  host.remove();
});

function tap(clientX: number, pointerType: string): MouseEvent {
  for (const type of ["pointerdown", "pointerup"])
    host.dispatchEvent(Object.assign(new MouseEvent(type, { clientX }), { pointerId: 1, pointerType }));
  const click = new MouseEvent("click", { clientX, cancelable: true });
  host.dispatchEvent(click);
  return click;
}

describe("BookEngine", () => {
  it("reports a jump to the other page of the shown spread", () => {
    engine.turnTo(3);
    expect(onFlip.mock.calls).toEqual([[3]]);
  });

  it("reports a jump to another spread once", () => {
    engine.turnTo(8);
    expect(onFlip.mock.calls).toEqual([[7]]);
  });

  it("leaves a middle touch to the bars only while Focus is on", () => {
    focus = true;
    expect(tap(320, "touch").defaultPrevented).toBe(false);
    expect(onFlip).not.toHaveBeenCalled();
    focus = false;
    expect(tap(320, "touch").defaultPrevented).toBe(true);
    expect(onFlip.mock.calls).toEqual([[5]]);
  });

  it("turns the page in Focus with a touch at the side or a mouse in the middle", () => {
    focus = true;
    tap(560, "touch");
    tap(280, "mouse");
    expect(onFlip.mock.calls).toEqual([[5], [3]]);
  });
});
