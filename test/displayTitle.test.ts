import { describe, expect, it } from "vitest";
import { cleanFileName, cleanTitle, shownBook, shownTitle } from "../src/book/displayTitle.ts";

describe("cleanTitle", () => {
  it("turns underscores into spaces", () => {
    expect(cleanTitle("The_Old_Man_and_the_Sea")).toBe("The Old Man and the Sea");
    expect(cleanTitle("Old Man __ Sea")).toBe("Old Man Sea");
  });

  it("splits a file-name title on its separators", () => {
    expect(cleanTitle("Hemingway_Ernest-The_Sun_Also_Rises")).toBe("Hemingway Ernest The Sun Also Rises");
    expect(cleanTitle("hemingway-ernest-fiesta")).toBe("hemingway ernest fiesta");
    expect(cleanTitle("Hemingway.Ernest.Fiesta")).toBe("Hemingway Ernest Fiesta");
    expect(cleanTitle("Farewell+to+Arms")).toBe("Farewell to Arms");
  });

  it("keeps decimals in a file-name title", () => {
    expect(cleanTitle("Guide_v2.5")).toBe("Guide v2.5");
    expect(cleanTitle("Guide_v1.2.3.final")).toBe("Guide v1.2.3 final");
    expect(cleanTitle("Part_1..5")).toBe("Part 1 5");
    expect(cleanTitle("Part_1.")).toBe("Part 1");
  });

  it("keeps hyphens and dots of a written title", () => {
    expect(cleanTitle("Saint-Exupéry")).toBe("Saint-Exupéry");
    expect(cleanTitle("Jean-Paul Sartre - Nausea")).toBe("Jean-Paul Sartre - Nausea");
    expect(cleanTitle("Dr. Jekyll")).toBe("Dr. Jekyll");
  });

  it("trims and keeps a title made only of separators", () => {
    expect(cleanTitle("  Fiesta  ")).toBe("Fiesta");
    expect(cleanTitle("___")).toBe("___");
  });
});

describe("cleanFileName", () => {
  it("cleans the name and keeps the extension", () => {
    expect(cleanFileName("Hemingway_Ernest-Fiesta.epub")).toBe("Hemingway Ernest Fiesta.epub");
    expect(cleanFileName("notes")).toBe("notes");
    expect(cleanFileName(".mobi")).toBe(".mobi");
  });
});

describe("shownBook", () => {
  const entry = { id: "b1", title: "The_Sun_Also_Rises", author: "Hemingway_Ernest" };

  it("shows a cleaned copy and leaves the stored entry alone", () => {
    expect(shownBook(entry, true)).toEqual({
      id: "b1",
      title: "The Sun Also Rises",
      author: "Hemingway Ernest",
    });
    expect(entry.title).toBe("The_Sun_Also_Rises");
  });

  it("shows the entry as stored when the setting is off", () => {
    expect(shownBook(entry, false)).toBe(entry);
  });
});

describe("shownTitle", () => {
  it("cleans only when the setting is on", () => {
    expect(shownTitle("Old_Man", true)).toBe("Old Man");
    expect(shownTitle("Old_Man", false)).toBe("Old_Man");
  });
});
