import { describe, expect, it } from "vitest";
import { isHardToRead, ownColorsStyle, storedOwnColors, withReadableText } from "../src/reader/ownColors.ts";

describe("isHardToRead", () => {
  it("warns below a contrast of 4.5 to 1", () => {
    expect(isHardToRead({ background: "#ffffff", text: "#767676" })).toBe(false);
    expect(isHardToRead({ background: "#ffffff", text: "#777777" })).toBe(true);
    expect(isHardToRead({ background: "#203040", text: "#304050" })).toBe(true);
    expect(isHardToRead({ background: "#203040", text: "#f0f0e0" })).toBe(false);
  });
});

describe("withReadableText", () => {
  it("keeps the background and takes the text colour that stands out", () => {
    const light = withReadableText({ background: "#cfe8cf", text: "#c0d8c0" });
    expect(light).toEqual({ background: "#cfe8cf", text: "#000000" });
    const dark = withReadableText({ background: "#203040", text: "#304050" });
    expect(dark).toEqual({ background: "#203040", text: "#ffffff" });
  });

  it("is readable on every grey", () => {
    for (let level = 0; level < 256; level++) {
      const background = `#${level.toString(16).padStart(2, "0").repeat(3)}`;
      expect(isHardToRead(withReadableText({ background, text: background })), background).toBe(false);
    }
  });
});

describe("ownColorsStyle", () => {
  it("gives the page, the bars and the desk around it the reader's colours", () => {
    expect(ownColorsStyle({ background: "#cfe8cf", text: "#102010" })).toMatchObject({
      "--paper": "#cfe8cf",
      "--ink": "#102010",
      "--ink-soft": "rgb(73, 92, 73)",
      "--desk": "rgb(186, 209, 186)",
      "--chrome": "rgba(207, 232, 207, 0.9)",
      "--chrome-ink": "#102010",
      "--pt-link": "#c8642d",
      colorScheme: "light",
    });
  });

  it("takes dark controls on a dark page", () => {
    expect(ownColorsStyle({ background: "#203040", text: "#f0f0e0" })).toMatchObject({
      "--desk": "rgb(19, 29, 38)",
      "--accent": "#c8642d",
      colorScheme: "dark",
    });
  });

  it("gives links the text colour where the accent would not show", () => {
    expect(ownColorsStyle({ background: "#c8642d", text: "#000000" })).toMatchObject({
      "--pt-link": "#000000",
      "--accent": "#000000",
      "--accent-ink": "#ffffff",
    });
  });

  it("keeps the bars and panels readable while the picked pair is not", () => {
    expect(ownColorsStyle({ background: "#ffffff", text: "#ffffff" })).toMatchObject({
      "--ink": "#ffffff",
      "--chrome-ink": "#000000",
      "--text": "#000000",
      "--ink-soft": "rgb(77, 77, 77)",
      "--muted": "rgb(77, 77, 77)",
    });
  });

  it("does not soften small text below a readable contrast", () => {
    expect(ownColorsStyle({ background: "#ffffff", text: "#767676" })["--ink-soft"]).toBe("#767676");
    expect(ownColorsStyle({ background: "#ffffff", text: "#606060" })["--ink-soft"]).toBe(
      "rgb(112, 112, 112)",
    );
  });

  it("marks a search match in a colour that shows on the page", () => {
    const mark = (background: string, text: string) => ownColorsStyle({ background, text })["--pt-highlight"];
    expect(mark("#ffffff", "#000000")).toBe("rgba(224, 122, 63, 0.4)");
    expect(mark("#203040", "#f0f0e0")).toBe("rgba(224, 122, 63, 0.5)");
    expect(mark("#c8642d", "#000000")).toBe("rgba(0, 0, 0, 0.25)");
  });
});

describe("storedOwnColors", () => {
  it("takes a stored pair and drops a broken one", () => {
    expect(storedOwnColors({ background: "#cfe8cf", text: "#102010" })).toEqual({
      background: "#cfe8cf",
      text: "#102010",
    });
    expect(storedOwnColors({ background: "red;}", text: "#102010" })).toBeNull();
    expect(storedOwnColors({ background: "#cfe8cf" })).toBeNull();
    expect(storedOwnColors("#cfe8cf")).toBeNull();
    expect(storedOwnColors(null)).toBeNull();
  });
});
