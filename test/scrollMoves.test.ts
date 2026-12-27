import { describe, expect, it } from "vitest";
import { scrollMoves } from "../src/reader/scrollMoves.ts";

const shape = (scrollHeight: number, clientHeight = 700, clientWidth = 390) => ({
  scrollHeight,
  clientHeight,
  clientWidth,
});

function opened() {
  let time = 1000;
  const moves = scrollMoves(() => time);
  moves.layoutMoved(500);
  moves.isReader(500, shape(9000));
  return { moves, wait: (ms: number) => (time += ms) };
}

describe("scrollMoves", () => {
  it("knows a scroll of the reader when the text kept its shape", () => {
    const { moves } = opened();
    expect(moves.isReader(620, shape(9000))).toBe(true);
  });

  it("does not take the place set by a layout for the reader", () => {
    const { moves } = opened();
    moves.layoutMoved(800);
    expect(moves.isReader(801, shape(9000))).toBe(false);
  });

  it.each([
    ["a chapter is drawn", shape(9025)],
    ["the window gets lower", shape(9000, 500)],
    ["the window gets wider", shape(9000, 700, 800)],
  ])("does not take a scroll for the reader when %s", (_what, next) => {
    const { moves } = opened();
    expect(moves.isReader(620, next)).toBe(false);
    expect(moves.isReader(620, next)).toBe(false);
    expect(moves.isReader(740, next)).toBe(true);
  });

  it("follows the reader while chapters are drawn during the same scroll", () => {
    const { moves, wait } = opened();
    expect(moves.isReader(620, shape(9000))).toBe(true);
    wait(150);
    expect(moves.isReader(760, shape(9400))).toBe(true);
    wait(150);
    expect(moves.isReader(900, shape(9900))).toBe(true);
    wait(250);
    expect(moves.isReader(960, shape(9990))).toBe(false);
  });

  it("counts a jump as the reader for the given time", () => {
    const { moves, wait } = opened();
    moves.readerMoves(2000);
    wait(1900);
    expect(moves.isReader(4000, shape(12000))).toBe(true);
    wait(300);
    expect(moves.isReader(4100, shape(12500))).toBe(false);
  });

  it("forgets the reader when a layout moves the text after a jump", () => {
    const { moves } = opened();
    moves.readerMoves(2000);
    moves.layoutMoved(700);
    expect(moves.isReader(700, shape(9000))).toBe(false);
  });

  it("counts one single jump after a new shape is known", () => {
    const { moves } = opened();
    moves.learnShape(shape(9500));
    expect(moves.isReader(3000, shape(9500))).toBe(true);
  });
});
