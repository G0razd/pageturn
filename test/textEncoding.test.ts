import { describe, expect, it } from "vitest";
import { applyTextFix, detectTextFix, fixTextRuns } from "../src/book/textEncoding.ts";

const MAC_ROMAN_CZECH =
  "ÑProË ne?î souhlasil sta¯ec. ÑJako ryb·¯ ryb·¯e.îSedÏli na Terase a†mnoho ryb·¯˘ si dÏlalo, û uchopilöÚ˘ru, ˝";

describe("applyTextFix", () => {
  it("reads Mac Roman glyphs as the Windows-1250 bytes they stand for", () => {
    expect(applyTextFix(MAC_ROMAN_CZECH, "macintosh")).toBe(
      "„Proč ne?” souhlasil stařec. „Jako rybář rybáře.”Seděli na Terase a mnoho rybářů si dělalo, ž uchopilšňůru, ý",
    );
  });

  it("keeps characters Mac Roman cannot hold", () => {
    expect(applyTextFix("sta¯ec ř", "macintosh")).toBe("stařec ř");
  });

  it("reads Latin-1 glyphs as Windows-1250 bytes", () => {
    expect(applyTextFix("pøíbìh", "windows-1252")).toBe("příběh");
  });

  it("joins spacing carons and acutes to the letter before them", () => {
    expect(applyTextFix("zˇaba, cˇesky´, rˇeka", "marks")).toBe("žaba, český, řeka");
  });
});

describe("fixTextRuns", () => {
  const line = (...runs: string[]) => runs.map((str) => ({ str, hasEOL: false }));

  it("joins an accent that starts a run to the letter that ends the last run with text", () => {
    expect(fixTextRuns(line("c", "", "ˇesky", "´ jazyk"), "marks")).toEqual(["č", "", "eský", " jazyk"]);
  });

  it("leaves an accent alone when no letter stands before it", () => {
    expect(fixTextRuns(line("´a", "1", "´b"), "marks")).toEqual(["´a", "1", "´b"]);
  });

  it("leaves an accent at the start of a line on that line", () => {
    const runs = [
      { str: "the line", hasEOL: false },
      { str: "", hasEOL: true },
      { str: "´Quoted´", hasEOL: true },
      { str: "¨ item", hasEOL: false },
    ];
    expect(fixTextRuns(runs, "marks")[0]).toBe("the line");
    expect(fixTextRuns(runs, "marks")[3]).toBe("¨ item");
  });

  it("repairs each run on its own", () => {
    expect(fixTextRuns(line("pøí", "bìh"), "windows-1252")).toEqual(["pří", "běh"]);
  });
});

describe("detectTextFix", () => {
  it("finds the Mac Roman reading in the real Czech sample", () => {
    expect(detectTextFix(MAC_ROMAN_CZECH)).toBe("macintosh");
  });

  it("finds spacing carons that sit after their letters", () => {
    expect(detectTextFix("zˇaba cˇesky´ rˇeka sˇkola zˇlutyˇ")).toBe("marks");
  });

  it("finds Latin-1 glyphs standing for Windows-1250 bytes", () => {
    expect(detectTextFix("pøíbìh øeka høbitov øíjen mìsto")).toBe("windows-1252");
  });

  it("leaves correct Czech text alone", () => {
    expect(
      detectTextFix("Stařec seděl na terase a díval se na šňůry, které žluté slunce zalévalo."),
    ).toBeNull();
  });

  it("needs several odd symbols before it fires", () => {
    expect(detectTextFix("sta¯ec")).toBeNull();
  });

  it("leaves plain English text alone", () => {
    expect(detectTextFix("The old man sat on the terrace and watched the lines in the sun.")).toBeNull();
  });
});
