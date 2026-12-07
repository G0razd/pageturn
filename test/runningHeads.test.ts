import { describe, expect, it } from "vitest";
import { runningHeads } from "../src/book/runningHeads.ts";

describe("runningHeads", () => {
  it("uses the first table-of-contents entry of each chapter", () => {
    const heads = runningHeads({
      title: "Alice",
      chapters: [{ title: "Section 1" }, { title: "Down the Rabbit-Hole" }, { title: "Section 3" }],
      toc: [
        { label: "Chapter I", target: { unit: 1, anchor: "a" }, children: [] },
        { label: "Later", target: { unit: 1, anchor: "b" }, children: [] },
      ],
    });
    expect(heads).toEqual(["Alice", "Chapter I", "Chapter I"]);
  });

  it("falls back to the chapter heading", () => {
    expect(runningHeads({ title: "B", chapters: [{ title: "Preface" }], toc: [] })).toEqual(["Preface"]);
  });
});
