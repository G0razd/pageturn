import { describe, expect, it } from "vitest";
import { isDeepLink, splashRemaining, startView } from "../src/library/start.ts";

describe("startView", () => {
  it("shows the landing page on a first visit", () => {
    expect(startView("", false)).toBe("home");
    expect(startView("#/", false)).toBe("home");
  });

  it("starts a returning reader in the library", () => {
    expect(startView("", true)).toBe("library");
    expect(startView("#/", true)).toBe("library");
  });

  it("keeps explicit routes", () => {
    expect(startView("#/home", true)).toBe("home");
    expect(startView("#/library", false)).toBe("library");
  });
});

describe("isDeepLink", () => {
  it("recognises links that open something directly", () => {
    expect(isDeepLink("#/read/alice-1a2b", "")).toBe(true);
    expect(isDeepLink("#/convert", "")).toBe(true);
    expect(isDeepLink("#/convert?from=mobi&to=epub", "")).toBe(true);
    expect(isDeepLink("#/open?url=https%3A%2F%2Fexample.com%2Fa.epub", "")).toBe(true);
    expect(isDeepLink("", "?url=https%3A%2F%2Fexample.com%2Fa.epub")).toBe(true);
  });

  it("treats the start routes as no deep link", () => {
    expect(isDeepLink("", "")).toBe(false);
    expect(isDeepLink("#/", "")).toBe(false);
    expect(isDeepLink("#/library", "")).toBe(false);
    expect(isDeepLink("#/home", "?utm_source=pwa")).toBe(false);
    expect(isDeepLink("#/read/", "")).toBe(false);
    expect(isDeepLink("#/converter", "")).toBe(false);
  });
});

describe("splashRemaining", () => {
  it("tops the splash up to its minimum", () => {
    expect(splashRemaining(200, false, false)).toBe(450);
    expect(splashRemaining(900, false, false)).toBe(0);
  });

  it("never holds back reduced motion or a deep link", () => {
    expect(splashRemaining(0, true, false)).toBe(0);
    expect(splashRemaining(0, false, true)).toBe(0);
  });
});
