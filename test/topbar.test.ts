import { describe, expect, it } from "vitest";
import { topbarActions, TOPBAR_ACTIONS } from "../src/reader/topbar.ts";

describe("topbarActions", () => {
  it("shows every action on a wide screen", () => {
    expect(topbarActions(720, TOPBAR_ACTIONS)).toEqual({ inline: [...TOPBAR_ACTIONS], menu: [] });
  });

  it("keeps contents, search and text settings in a phone's bar and moves the rest to the menu", () => {
    expect(topbarActions(719, TOPBAR_ACTIONS)).toEqual({
      inline: ["toc", "search", "settings"],
      menu: ["focus", "fullscreen", "view", "export", "fixText", "share"],
    });
  });

  it("leaves out actions the device does not offer", () => {
    expect(topbarActions(390, ["toc", "search", "view", "share", "settings"]).menu).toEqual([
      "view",
      "share",
    ]);
  });
});
