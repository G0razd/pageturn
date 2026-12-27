import { describe, expect, it } from "vitest";
import { forgettingSafari } from "../src/library/safari.ts";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";
const SAFARI_PHONE = `${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`;
const SAFARI_MAC = `${MAC} Version/18.5 Safari/605.1.15`;

const visit = (userAgent: string, more = {}) =>
  forgettingSafari({ userAgent, maxTouchPoints: 0, installed: false, brave: false, ...more });

describe("a Safari that can delete the library", () => {
  it("is Safari on an iPhone, an iPad and a Mac", () => {
    expect(visit(SAFARI_PHONE, { maxTouchPoints: 5 })).toBe("phone");
    expect(visit(SAFARI_MAC, { maxTouchPoints: 5 })).toBe("phone");
    expect(visit(SAFARI_MAC)).toBe("mac");
  });

  it("is not the installed app", () => {
    expect(visit(SAFARI_PHONE, { installed: true })).toBeNull();
    expect(visit(SAFARI_MAC, { installed: true })).toBeNull();
  });

  it("is not Brave, which calls itself Safari on an iPhone", () => {
    expect(visit(SAFARI_PHONE, { brave: true })).toBeNull();
  });

  it.each([
    ["Chrome on an iPhone", `${IPHONE} CriOS/140.0.7339.39 Mobile/15E148 Safari/604.1`],
    ["Firefox on an iPhone", `${IPHONE} FxiOS/142.0 Mobile/15E148 Safari/605.1.15`],
    ["Edge on an iPhone", `${IPHONE} Version/18.0 EdgiOS/139.0.3405.86 Mobile/15E148 Safari/604.1`],
    ["DuckDuckGo on an iPhone", `${IPHONE} Version/18.5 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15`],
    ["DuckDuckGo on a Mac", `${SAFARI_MAC} Ddg/18.5`],
    ["an app that shows web pages", `${IPHONE} Mobile/15E148`],
    [
      "Chrome on a Mac",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
    ],
    [
      "Firefox on a Mac",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:142.0) Gecko/20100101 Firefox/142.0",
    ],
    [
      "the old Android browser",
      "Mozilla/5.0 (Linux; U; Android 4.0.3; en-us) AppleWebKit/534.30 (KHTML, like Gecko) Version/4.0 Mobile Safari/534.30",
    ],
    [
      "GNOME Web",
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
    ],
  ])("is not %s", (_name, userAgent) => {
    expect(visit(userAgent)).toBeNull();
  });
});
