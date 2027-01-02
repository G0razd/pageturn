// @vitest-environment jsdom
import { act, useLayoutEffect, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReflowBook } from "../src/book/types.ts";
import { useWidePictures } from "../src/reader/useWidePictures.ts";

const HTML = { __html: '<img style="float: left; width: 200px">' };
const book = {} as ReflowBook;
let root: Root;
let frames: FrameRequestCallback[];

function Article({ width }: { width: number }) {
  const article = useRef<HTMLElement>(null);
  const arrange = useWidePictures(article, book);
  useLayoutEffect(arrange, [width]);
  return <article ref={article} style={{ width, fontSize: 17 }} dangerouslySetInnerHTML={HTML} />;
}

const show = (width: number) => act(() => root.render(<Article width={width} />));
const picture = () => document.querySelector("img")!;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  document.body.innerHTML = "<div></div>";
  root = createRoot(document.body.firstElementChild!);
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

it("measures the pictures anew for every layout", () => {
  show(300);
  expect(picture().style.marginLeft).toBe("calc(50% - 100px)");
  show(800);
  expect(picture().getAttribute("style")).toBe("float: left; width: 200px");
});

it("measures again when a picture arrives", () => {
  show(300);
  document.querySelector("article")!.style.width = "800px";
  picture().dispatchEvent(new Event("load"));
  frames.splice(0).forEach((frame) => frame(0));
  expect(picture().getAttribute("style")).toBe("float: left; width: 200px");
});
