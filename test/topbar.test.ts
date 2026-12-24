import { describe, expect, it } from "vitest";
import { topbarItems, topbarLayout } from "../src/reader/topbar.ts";

const search = { key: "search/open", placement: "start", pinned: true } as const;
const notes = { key: "notes/open" };

describe("topbarItems", () => {
  it("puts start buttons after contents and the rest before share", () => {
    expect(topbarItems([], [notes, search]).map((item) => item.key)).toEqual([
      "toc",
      "search/open",
      "focus",
      "fullscreen",
      "view",
      "export",
      "fixText",
      "notes/open",
      "share",
      "settings",
    ]);
  });

  it("leaves out hidden actions", () => {
    expect(topbarItems(["fullscreen", "export", "fixText", "share"]).map((item) => item.key)).toEqual([
      "toc",
      "focus",
      "view",
      "settings",
    ]);
  });
});

describe("topbarLayout", () => {
  const items = topbarItems([], [notes, search]);

  it("shows every action on a wide screen", () => {
    const layout = topbarLayout(720, items);
    expect(layout.inline).toHaveLength(10);
    expect(layout.menu).toEqual([]);
  });

  it("keeps contents, search and text settings in a phone's bar and moves the rest to the menu", () => {
    expect(topbarLayout(719, items)).toEqual({
      inline: ["toc", "search/open", "settings"],
      menu: ["focus", "fullscreen", "view", "export", "fixText", "notes/open", "share"],
    });
  });
});
