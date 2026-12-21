// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { isLayoutTable, unwrapLayoutTables } from "../src/book/layoutTables.ts";
import { sanitizeHtml } from "../src/book/sanitize.ts";

const speech = "The robots work and do not tire, said the director to the visitor. ".repeat(3);

function playRows(count: number): string {
  return Array.from(
    { length: count },
    (_, index) =>
      `<tr><td style="vertical-align: top; height: 40px">Speaker ${index}</td><td>${speech}</td></tr>`,
  ).join("");
}

function play(rows: number): string {
  return (
    `<p>Title</p><table id="outer" style="display: inline-table; width: 650px; background-color: #EFEFEF"><caption>Cast</caption><tr><td>` +
    `<table width="600"><tbody>${playRows(rows)}</tbody></table></td></tr></table>`
  );
}

function fragment(html: string): DocumentFragment {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template.content;
}

describe("isLayoutTable", () => {
  it("takes a long table that holds nearly all the text", () => {
    expect(isLayoutTable(4_000, 5_000)).toBe(true);
  });

  it("keeps a table that holds less than four fifths of the text", () => {
    expect(isLayoutTable(4_000, 5_001)).toBe(false);
  });

  it("keeps a short table even when it is all the text", () => {
    expect(isLayoutTable(3_999, 3_999)).toBe(false);
  });
});

describe("unwrapLayoutTables", () => {
  it("turns a table wrapping the whole book, and the table inside it, into rows of blocks", () => {
    const root = fragment(unwrapLayoutTables(play(40)));
    expect(root.querySelectorAll("table, tr, td")).toHaveLength(0);
    expect(root.querySelectorAll(".pt-unwrapped-table")).toHaveLength(2);
    expect(root.querySelectorAll(".pt-unwrapped-row")).toHaveLength(41);
    expect(root.querySelectorAll(".pt-unwrapped-cell")).toHaveLength(81);
    expect(Array.from(root.querySelectorAll(".pt-unwrapped-row")).at(-1)?.textContent).toBe(
      `Speaker 39 ${speech} `,
    );
  });

  it("keeps ids and colours but drops the table's fixed sizes and display", () => {
    const outer = fragment(unwrapLayoutTables(play(40))).querySelector("#outer") as HTMLElement;
    expect(outer.tagName).toBe("DIV");
    expect(outer.textContent?.startsWith("Cast\nSpeaker 0 The robots")).toBe(true);
    expect(outer.getAttribute("style")).toBe("background-color: rgb(239, 239, 239);");
    const cell = fragment(unwrapLayoutTables(play(40))).querySelector(
      ".pt-unwrapped-cell .pt-unwrapped-cell",
    );
    expect(cell?.getAttribute("style")).toBe("vertical-align: top;");
  });

  it("keeps ids on row groups and the text of every caption, heading row and footer", () => {
    const rows = playRows(40);
    const html =
      `<table><caption>First</caption><thead id="cast"><tr><th>Who</th><th>Says</th></tr></thead>` +
      `<tbody id="act-1">${rows}</tbody><tfoot><tr><td>Curtain</td></tr></tfoot><caption>Second</caption></table>`;
    const root = fragment(unwrapLayoutTables(html));
    expect(root.querySelector("#cast")?.textContent).toBe("Who Says \n");
    expect(root.querySelector("#act-1 .pt-unwrapped-row")?.textContent).toBe(`Speaker 0 ${speech} `);
    expect(
      Array.from(root.querySelectorAll(".pt-unwrapped-caption"), (caption) => caption.textContent),
    ).toEqual(["First", "Second"]);
    expect(root.textContent).toContain("Curtain");
  });

  it("lays cells side by side only in rows with more than one cell", () => {
    const root = fragment(unwrapLayoutTables(play(40)));
    expect(root.querySelectorAll(".pt-unwrapped-columns")).toHaveLength(40);
    expect(root.querySelector("#outer .pt-unwrapped-row")?.className).toBe("pt-unwrapped-row");
  });

  it("drops inline flex sizing from cells", () => {
    const html = play(40).replace("<td>The", '<td style="flex: none; color: red">The');
    const cell = fragment(unwrapLayoutTables(html)).querySelector('[style*="red"]');
    expect(cell?.getAttribute("style")).toBe("color: red;");
  });

  it("leaves a short table in a long chapter exactly as it was", () => {
    const html = `<p>${speech.repeat(40)}</p><table><tr><td>a</td><td>b</td></tr></table>`;
    expect(unwrapLayoutTables(html)).toBe(html);
  });

  it("leaves a chapter that is one short table exactly as it was", () => {
    const html = play(3);
    expect(unwrapLayoutTables(html)).toBe(html);
  });
});

describe("sanitizeHtml", () => {
  it("unwraps a layout table while sanitising", () => {
    const root = fragment(sanitizeHtml(play(40)));
    expect(root.querySelector("table")).toBeNull();
    expect(root.querySelectorAll(".pt-unwrapped-row")).toHaveLength(41);
  });
});
