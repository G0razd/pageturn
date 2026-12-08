// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TextFixNotice } from "../src/reader/TextFixNotice.tsx";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<TextFixNotice paged enabled={false} onChange={() => undefined} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const notice = () => host.querySelector(".pt-text-fix-notice");

describe("TextFixNotice", () => {
  it("hides itself after a few seconds", () => {
    act(() => vi.advanceTimersByTime(7900));
    expect(notice()).not.toBeNull();
    act(() => vi.advanceTimersByTime(200));
    expect(notice()).toBeNull();
  });

  it("stays while it has focus", () => {
    act(() => host.querySelector("button")!.focus());
    act(() => vi.advanceTimersByTime(20000));
    expect(notice()).not.toBeNull();
  });

  it("closes on the close button", () => {
    const close = host.querySelectorAll("button")[1]!;
    act(() => close.click());
    expect(notice()).toBeNull();
  });

  it("names the book, not the PDF, for a reflowable book", () => {
    act(() => root.render(<TextFixNotice paged={false} enabled onChange={() => undefined} />));
    expect(notice()?.textContent).toContain("Some characters in this book were garbled");
  });
});
