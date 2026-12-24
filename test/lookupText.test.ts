import { describe, expect, it } from "vitest";
import { htmlToText } from "../src/lookup/text.ts";
import { lookupAvailability, lookupTerm, wordCount } from "../src/lookup/selection.ts";
import { placeFloating } from "../src/plugins/selection.ts";

describe("htmlToText", () => {
  it("strips tags and keeps the text", () => {
    expect(
      htmlToText('A <a rel="mw:WikiLink" href="/wiki/shrub" title="shrub">shrub</a> of <i>Rosa</i>.'),
    ).toBe("A shrub of Rosa.");
  });

  it("drops nested lists and empty spans", () => {
    expect(
      htmlToText('To move.\n<ol><li><span class="usage-label-sense"></span> To <a>move</a>.</li></ol>'),
    ).toBe("To move.");
  });

  it("decodes entities but never turns them back into markup", () => {
    expect(htmlToText("a &amp; b &lt;script&gt; &#233; &#x41;&nbsp;c")).toBe("a & b <script> é A c");
  });

  it("leaves script content as inert text", () => {
    expect(htmlToText("x<script>alert(1)</script>y")).toBe("xalert(1)y");
  });
});

describe("selection rules", () => {
  it("counts words", () => {
    expect(wordCount("  one  two three ")).toBe(3);
    expect(wordCount("   ")).toBe(0);
  });

  it("allows Define up to 3 words and Explain up to 8", () => {
    expect(lookupAvailability("rose")).toEqual({ define: true, explain: true });
    expect(lookupAvailability("one two three")).toEqual({ define: true, explain: true });
    expect(lookupAvailability("one two three four")).toEqual({ define: false, explain: true });
    expect(lookupAvailability("one two three four five six seven eight nine")).toEqual({
      define: false,
      explain: false,
    });
  });

  it("trims punctuation around the lookup term", () => {
    expect(lookupTerm("“rose,”")).toBe("rose");
    expect(lookupTerm("don't")).toBe("don't");
  });
});

describe("placeFloating", () => {
  const viewport = { width: 800, height: 600 };
  const size = { width: 200, height: 40 };
  const anchor = { top: 300, bottom: 320, left: 100, right: 180 };

  it("sits above the selection when there is room", () => {
    expect(placeFloating(anchor, size, viewport, "above")).toEqual({ left: 40, top: 250 });
  });

  it("goes below when there is no room above", () => {
    expect(placeFloating({ ...anchor, top: 20, bottom: 40 }, size, viewport, "above").top).toBe(50);
  });

  it("prefers below on touch and falls back above at the bottom edge", () => {
    expect(placeFloating(anchor, size, viewport, "below").top).toBe(330);
    expect(placeFloating({ ...anchor, top: 560, bottom: 580 }, size, viewport, "below").top).toBe(510);
  });

  it("keeps the box inside the viewport horizontally", () => {
    expect(placeFloating({ ...anchor, left: 0, right: 10 }, size, viewport, "above").left).toBe(8);
    expect(placeFloating({ ...anchor, left: 790, right: 800 }, size, viewport, "above").left).toBe(592);
  });
});
