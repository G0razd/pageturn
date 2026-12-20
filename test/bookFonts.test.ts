import { describe, expect, it, vi } from "vitest";
import { charactersOf, loadBookFonts } from "../src/reader/bookFonts.ts";

describe("charactersOf", () => {
  it("lists every character of the book once", () => {
    expect(charactersOf(["baa", "cab ž"])).toBe(" abcž");
  });
});

describe("loadBookFonts", () => {
  it("asks for the upright and italic face with the letters of the book", async () => {
    const load = vi.fn(() => Promise.resolve(["face"]));
    const result = await loadBookFonts('"Literata", serif', "abž", load);
    expect(load.mock.calls).toEqual([
      ['400 17px "Literata", serif', "abž"],
      ['italic 400 17px "Literata", serif', "abž"],
    ]);
    expect(result.inTime).toBe(true);
    expect(await result.late).toBe(false);
  });

  it("reports a late font even when the book has no second face", async () => {
    const load = async (font: string) => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      if (font.startsWith("italic")) throw new Error("missing");
      return ["face"];
    };
    const result = await loadBookFonts("serif", "a", load, 5);
    expect(await result.late).toBe(true);
  });

  it("does not report a font that failed late", async () => {
    const load = async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      throw new Error("offline");
    };
    expect(await (await loadBookFonts("serif", "a", load, 5)).late).toBe(false);
  });

  it("does not hold the book back for a slow font and reports when it arrives", async () => {
    let arrive: (faces: string[]) => void = () => undefined;
    const slow = new Promise<string[]>((resolve) => (arrive = resolve));
    const result = await loadBookFonts("serif", "a", () => slow, 5);
    expect(result.inTime).toBe(false);
    arrive(["face"]);
    expect(await result.late).toBe(true);
  });

  it("opens the book at once when the font cannot be loaded", async () => {
    const result = await loadBookFonts("serif", "a", () => Promise.reject(new Error("offline")), 60_000);
    expect(result.inTime).toBe(true);
    expect(await result.late).toBe(false);
  });
});
