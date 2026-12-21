import { describe, expect, it } from "vitest";

const sources = import.meta.glob<string>(
  ["../src/**/*.{ts,tsx,css}", "../api/**/*.ts", "../support/**/*.html", "../index.html"],
  { query: "?raw", import: "default", eager: true },
);

describe("source encoding", () => {
  it("reads some source files", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(50);
  });

  it("has no replacement character left by a broken encoding", () => {
    const broken = Object.entries(sources)
      .filter(([, text]) => text.includes("\uFFFD"))
      .map(([path]) => path);
    expect(broken).toEqual([]);
  });
});
