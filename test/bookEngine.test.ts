// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TurnStyle } from "../src/perf/policy.ts";
import { BookEngine } from "../src/reader/bookEngine.ts";

let engine: BookEngine;
let host: HTMLElement;
let focus = false;
let turnStyle: TurnStyle = "none";
let viewport: EventTarget & { scale: number };
const onFlip = vi.fn<(index: number) => void>();

beforeEach(() => {
  focus = false;
  turnStyle = "none";
  viewport = Object.assign(new EventTarget(), { scale: 1 });
  vi.stubGlobal("visualViewport", viewport);
  host = document.createElement("div");
  document.body.append(host);
  engine = new BookEngine(host, {
    source: { count: 12, width: 300, height: 400, spread: true, startPage: 4, fill: () => undefined },
    turnStyle: () => turnStyle,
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
  vi.unstubAllGlobals();
});

function zoom(scale: number) {
  viewport.scale = scale;
  viewport.dispatchEvent(new Event("resize"));
}

function swipe(from: number, to: number, pointerType: string, on: HTMLElement = host) {
  const send = (type: string, clientX: number) =>
    on.dispatchEvent(Object.assign(new MouseEvent(type, { clientX }), { pointerId: 1, pointerType }));
  send("pointerdown", from);
  send("pointermove", to);
  const dragged = host.classList.contains("dragging");
  send("pointerup", to);
  return dragged;
}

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

  it("turns no page with a tap while the page is enlarged, and turns again at normal size", () => {
    zoom(1.25);
    expect(tap(560, "touch").defaultPrevented).toBe(false);
    tap(40, "touch");
    expect(onFlip).not.toHaveBeenCalled();
    zoom(1);
    tap(560, "touch");
    expect(onFlip.mock.calls).toEqual([[5]]);
  });

  it("starts no drag with a finger while the page is enlarged, and drags again at normal size", () => {
    turnStyle = "slide";
    const animation = { pause: vi.fn(), play: vi.fn(), reverse: vi.fn(), cancel: vi.fn() };
    Element.prototype.animate = () =>
      ({ ...animation, finished: new Promise(() => undefined) }) as unknown as Animation;
    host.setPointerCapture = () => undefined;
    zoom(1.25);
    expect(swipe(500, 100, "touch")).toBe(false);
    zoom(1);
    expect(swipe(500, 100, "touch")).toBe(true);
  });

  it("still turns with the mouse while the page is enlarged", () => {
    zoom(1.25);
    tap(560, "mouse");
    expect(onFlip.mock.calls).toEqual([[5]]);
  });

  it("lets the browser move the page sideways only while it is enlarged", () => {
    expect(host.classList.contains("enlarged")).toBe(false);
    zoom(1.25);
    expect(host.classList.contains("enlarged")).toBe(true);
    zoom(1);
    expect(host.classList.contains("enlarged")).toBe(false);
  });

  it("turns with a swipe beside the page, and leaves a mouse drag and a tap there alone", () => {
    engine.destroy();
    const stage = document.createElement("main");
    stage.className = "pt-stage";
    host.replaceWith(stage);
    stage.append(host);
    engine = new BookEngine(host, {
      source: { count: 12, width: 300, height: 400, spread: false, startPage: 4, fill: () => undefined },
      turnStyle: () => "none",
      window: () => ({ behind: 0, ahead: 0, keep: 4 }),
      light: () => true,
      focus: () => false,
      parallax: false,
      onFlip,
      onPageClick: () => undefined,
    });
    host.querySelector(".book3d-pages")!.getBoundingClientRect = () => new DOMRect(0, 0, 300, 400);
    onFlip.mockClear();
    swipe(280, 20, "mouse", stage);
    swipe(200, 200, "touch", stage);
    expect(onFlip).not.toHaveBeenCalled();
    swipe(280, 20, "touch", stage);
    swipe(20, 280, "touch", stage);
    expect(onFlip.mock.calls).toEqual([[5], [4]]);
    const removed = vi.spyOn(stage, "removeEventListener");
    engine.destroy();
    expect(removed.mock.calls.map(([type]) => type)).toEqual([
      "pointerdown",
      "pointermove",
      "pointerup",
      "pointercancel",
    ]);
    stage.remove();
  });

  it("drags the page with a finger that starts beside it, never with the mouse", () => {
    turnStyle = "slide";
    engine.destroy();
    const stage = document.createElement("main");
    stage.className = "pt-stage";
    host.replaceWith(stage);
    stage.append(host);
    Element.prototype.animate = () =>
      ({ pause: vi.fn(), cancel: vi.fn(), finished: new Promise(() => undefined) }) as unknown as Animation;
    engine = new BookEngine(host, {
      source: { count: 12, width: 300, height: 400, spread: false, startPage: 4, fill: () => undefined },
      turnStyle: () => turnStyle,
      window: () => ({ behind: 0, ahead: 0, keep: 4 }),
      light: () => true,
      focus: () => false,
      parallax: false,
      onFlip,
      onPageClick: () => undefined,
    });
    const pages = host.querySelector<HTMLElement>(".book3d-pages")!;
    pages.getBoundingClientRect = () => new DOMRect(0, 0, 300, 400);
    const capture = vi.fn();
    stage.setPointerCapture = capture;
    const send = (type: string, clientX: number, pointerType: string) =>
      stage.dispatchEvent(Object.assign(new MouseEvent(type, { clientX }), { pointerId: 1, pointerType }));
    send("pointerdown", 295, "mouse");
    send("pointermove", 100, "mouse");
    expect(host.classList.contains("dragging")).toBe(false);
    send("pointerup", 100, "mouse");
    send("pointerdown", 250, "touch");
    send("pointermove", 100, "touch");
    expect(host.classList.contains("dragging")).toBe(true);
    expect(capture).toHaveBeenCalledWith(1);
    stage.remove();
  });
});
