// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { holdPlace, progressInSection, topInSection } from "../src/reader/holdPlace.ts";

const ESTIMATE = 2400;
const COLLAPSED_MARGINS = 50;
let resized: () => void;
let heights: Map<HTMLElement, number>;

function chapters(...real: number[]) {
  const scroller = document.createElement("div");
  const article = document.createElement("article");
  scroller.append(article);
  const sections = real.map((height, index) => {
    const section = document.createElement("section");
    heights.set(section, height);
    const drawnHeight = () => {
      if (section.dataset.drawn) return heights.get(section)!;
      if (section.style.getPropertyValue("content-visibility") !== "visible") return ESTIMATE;
      const contained = section.style.getPropertyValue("contain").includes("layout");
      return heights.get(section)! - (contained ? 0 : COLLAPSED_MARGINS);
    };
    Object.defineProperty(section, "offsetHeight", { get: drawnHeight });
    Object.defineProperty(section, "offsetTop", {
      get: () => sections.slice(0, index).reduce((top, before) => top + before.offsetHeight, 0),
    });
    article.append(section);
    return section;
  });
  document.body.append(scroller);
  return { scroller, sections };
}

beforeEach(() => {
  heights = new Map();
  vi.useFakeTimers();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      connected = false;
      constructor(callback: () => void) {
        resized = () => this.connected && callback();
      }
      observe() {
        this.connected = true;
      }
      disconnect() {
        this.connected = false;
      }
    },
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("holdPlace", () => {
  it("opens the middle of a long chapter by its real height", () => {
    const { scroller, sections } = chapters(13000, 13000);
    holdPlace(scroller, sections[1]!, () => topInSection(sections[1]!, 0.5));
    expect(scroller.scrollTop).toBe(8900);
  });

  it("opens the middle of a short chapter by its real height", () => {
    const { scroller, sections } = chapters(300, 300);
    holdPlace(scroller, sections[1]!, () => topInSection(sections[1]!, 0.5));
    expect(scroller.scrollTop).toBe(2550);
  });

  it("keeps the place when the chapter before it is drawn", () => {
    const { scroller, sections } = chapters(13000, 13000);
    holdPlace(scroller, sections[1]!, () => topInSection(sections[1]!, 0.5));
    sections[0]!.dataset.drawn = "yes";
    resized();
    expect(scroller.scrollTop).toBe(19500);
  });

  it.each(["wheel", "touchstart", "pointerdown", "keydown"])("lets go on %s", (type) => {
    const { scroller, sections } = chapters(13000, 13000);
    holdPlace(scroller, sections[1]!, () => topInSection(sections[1]!, 0.5));
    window.dispatchEvent(new Event(type));
    scroller.scrollTop = 40;
    resized();
    expect(scroller.scrollTop).toBe(40);
    expect(sections[1]!.style.getPropertyValue("content-visibility")).toBe("");
    expect(sections[1]!.style.getPropertyValue("contain")).toBe("");
  });

  it("lets go after two seconds", () => {
    const { scroller, sections } = chapters(13000, 13000);
    holdPlace(scroller, sections[1]!, () => topInSection(sections[1]!, 0.5));
    vi.advanceTimersByTime(2000);
    scroller.scrollTop = 40;
    resized();
    expect(scroller.scrollTop).toBe(40);
  });

  it("lets go when the scrollbar is dragged", () => {
    const { scroller, sections } = chapters(13000, 13000);
    holdPlace(scroller, sections[1]!, () => topInSection(sections[1]!, 0.5));
    scroller.scrollTop = 40;
    scroller.dispatchEvent(new Event("scroll"));
    resized();
    expect(scroller.scrollTop).toBe(40);
  });

  it("holds on through its own scroll event", () => {
    const { scroller, sections } = chapters(13000, 13000);
    holdPlace(scroller, sections[1]!, () => topInSection(sections[1]!, 0.5));
    scroller.dispatchEvent(new Event("scroll"));
    sections[0]!.dataset.drawn = "yes";
    resized();
    expect(scroller.scrollTop).toBe(19500);
  });

  it("saves the same place it opened", () => {
    const { scroller, sections } = chapters(13000, 10000);
    holdPlace(scroller, sections[1]!, () => topInSection(sections[1]!, 0.25) - 72);
    expect(progressInSection(sections[1]!, scroller.scrollTop + 72)).toBe(0.25);
  });

  it("keeps the saved progress between 0 and 1", () => {
    const { sections } = chapters(300, 300);
    expect(progressInSection(sections[1]!, 0)).toBe(0);
    expect(progressInSection(sections[1]!, 90000)).toBe(1);
  });

  it("does not let the browser move the text while it holds the place", () => {
    const { scroller, sections } = chapters(13000, 13000);
    const letGo = holdPlace(scroller, sections[1]!, () => topInSection(sections[1]!, 0.5));
    expect(scroller.style.getPropertyValue("overflow-anchor")).toBe("none");
    letGo();
    expect(scroller.style.getPropertyValue("overflow-anchor")).toBe("");
  });

  it("leaves the chapter its real height when it lets go before the first frame", () => {
    const { scroller, sections } = chapters(13000, 8686);
    const setProperty = vi.spyOn(sections[1]!.style, "setProperty");
    holdPlace(scroller, sections[1]!, () => topInSection(sections[1]!, 0.5))();
    expect(setProperty.mock.lastCall).toEqual(["contain-intrinsic-size", "auto 8686px"]);
  });

  it("never scrolls above the start", () => {
    const { scroller, sections } = chapters(300);
    holdPlace(scroller, sections[0]!, () => -72);
    expect(scroller.scrollTop).toBe(0);
  });
});
