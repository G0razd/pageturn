// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  hasOwnColors,
  hasUnreadableText,
  publisherColorsCss,
  themeColorsCss,
  unitScope,
  unreadableUnits,
  type TextStyle,
} from "../src/reader/bookColors.ts";
import { blend, contrastRatio, isReadable, parseColor, type Rgba } from "../src/reader/contrast.ts";

const NIGHT_PAPER: Rgba = [30, 29, 27, 1];
const NIGHT_INK: Rgba = [217, 211, 199, 1];

function styledBy(styles: Record<string, Partial<TextStyle>>) {
  return (element: Element): TextStyle => ({
    ink: "rgb(217, 211, 199)",
    background: "rgba(0, 0, 0, 0)",
    image: "none",
    hidden: false,
    ...styles[element.id],
  });
}

function unreadable(html: string, styles: Record<string, Partial<TextStyle>>) {
  const root = document.createElement("div");
  root.innerHTML = html;
  for (const id of Object.keys(styles)) root.querySelector(`#${id}`)!.setAttribute("bgcolor", "");
  return hasUnreadableText(root, { ink: NIGHT_INK, backdrop: NIGHT_PAPER }, styledBy(styles));
}

describe("parseColor", () => {
  it("reads computed colours with and without alpha", () => {
    expect(parseColor("rgb(239, 239, 239)")).toEqual([239, 239, 239, 1]);
    expect(parseColor("rgba(0, 10, 20, 0.5)")).toEqual([0, 10, 20, 0.5]);
  });

  it("gives up on a colour it cannot measure", () => {
    expect(parseColor("color(srgb 1 1 1)")).toBeNull();
    expect(parseColor("")).toBeNull();
  });
});

describe("contrast", () => {
  it("matches the WCAG reference values in either order", () => {
    expect(contrastRatio([0, 0, 0, 1], [255, 255, 255, 1])).toBeCloseTo(21, 5);
    expect(contrastRatio([255, 255, 255, 1], [0, 0, 0, 1])).toBeCloseTo(21, 5);
    expect(contrastRatio([119, 119, 119, 1], [255, 255, 255, 1])).toBeCloseTo(4.48, 2);
    expect(contrastRatio([255, 0, 0, 1], [255, 255, 255, 1])).toBeCloseTo(4, 1);
    expect(contrastRatio([0, 0, 255, 1], [255, 255, 255, 1])).toBeCloseTo(8.59, 2);
  });

  it("mixes a see-through colour with what is under it", () => {
    expect(blend([255, 255, 255, 0.5], [0, 0, 0, 1])).toEqual([127.5, 127.5, 127.5, 1]);
  });

  it("draws the line at 3 to 1", () => {
    expect(isReadable([148, 148, 148, 1], [255, 255, 255, 1])).toBe(true);
    expect(isReadable([150, 150, 150, 1], [255, 255, 255, 1])).toBe(false);
    expect(isReadable([0, 0, 0, 0.2], [255, 255, 255, 1])).toBe(false);
  });
});

describe("hasOwnColors", () => {
  it("finds inline colours and old colour attributes", () => {
    expect(hasOwnColors('<td class="x" style="width: 1px; background-color: #efefef">')).toBe(true);
    expect(hasOwnColors('<font color="#fff">')).toBe(true);
    expect(hasOwnColors('<table bgcolor="#000">')).toBe(true);
  });

  it("passes over chapters with none", () => {
    expect(hasOwnColors('<p class="bgcolor" style="margin: 0">color and background</p>')).toBe(false);
  });
});

describe("hasUnreadableText", () => {
  it("finds the theme's pale text in a book's pale box, as in R.U.R. at night", () => {
    const html = '<table id="box"><tbody><tr><td>Karel</td></tr></tbody></table>';
    expect(unreadable(html, { box: { background: "rgb(239, 239, 239)" } })).toBe(true);
    expect(unreadable(html, { box: { background: "rgb(0, 0, 34)" } })).toBe(false);
  });

  it("measures text over a see-through box against the paper", () => {
    const html = '<div id="box"><p>text</p></div>';
    expect(unreadable(html, { box: { background: "rgba(255, 255, 255, 0.9)" } })).toBe(true);
    expect(unreadable(html, { box: { background: "rgba(255, 255, 255, 0.05)" } })).toBe(false);
  });

  it("counts text over a picture as unreadable until a solid box covers it", () => {
    const html = '<div id="picture"><p id="box">text</p></div>';
    const picture = { image: 'url("paper.png")' };
    expect(unreadable(html, { picture })).toBe(true);
    expect(unreadable(html, { picture, box: { background: "rgb(0, 0, 0)" } })).toBe(false);
  });

  it("counts a colour it cannot measure as unreadable", () => {
    expect(unreadable('<p id="a">text</p>', { a: { ink: "color(srgb 1 1 1)" } })).toBe(true);
    expect(unreadable('<p id="a">text</p>', { a: { background: "lab(50 0 0)" } })).toBe(true);
  });

  it("looks up styles only where a colour can change", () => {
    const root = document.createElement("div");
    root.innerHTML =
      '<p><b>x</b></p><p style="margin: 0">x</p><p style="color: red" id="a">x</p><a id="b">x</a><mark id="c">x</mark>';
    const asked: string[] = [];
    const styleOf = (element: Element) => {
      asked.push(element.id);
      return styledBy({})(element);
    };
    expect(hasUnreadableText(root, { ink: NIGHT_INK, backdrop: NIGHT_PAPER }, styleOf)).toBe(false);
    expect(asked).toEqual(["a", "b", "c"]);
  });

  it("ignores boxes with no text and hidden text", () => {
    const pale = { background: "rgb(255, 255, 255)" };
    expect(unreadable('<div id="a"> <b id="b"></b></div>', { a: pale })).toBe(false);
    expect(unreadable('<div id="a"><p>text</p></div>', { a: { ...pale, hidden: true } })).toBe(false);
  });
});

describe("unreadableUnits", () => {
  it("measures the same box again when it inherits another text colour", () => {
    const reader = document.createElement("div");
    document.body.append(reader);
    const box = '<i style="background-color: rgb(0, 0, 0)">word</i>';
    const html = ["rgb(255, 255, 255)", "rgb(10, 10, 10)"].map(
      (ink) => `<p style="color: ${ink}">${box}</p>`,
    );
    expect(
      unreadableUnits(
        html.map((part) => ({ html: part, text: "", title: "" })),
        reader,
      ),
    ).toEqual([1]);
  });

  it("names only the chapters with unreadable text and leaves nothing behind", () => {
    const reader = document.createElement("div");
    document.body.append(reader);
    const chapter = (html: string) => ({ html, text: "", title: "" });
    const units = unreadableUnits(
      [
        chapter("<p>plain</p>"),
        chapter('<p style="color: rgb(255, 255, 255); background-color: rgb(250, 250, 250)">pale</p>'),
        chapter('<p style="color: rgb(0, 0, 0); background-color: rgb(250, 250, 250)">dark</p>'),
      ],
      reader,
    );
    expect(units).toEqual([1]);
    expect(reader.childElementCount).toBe(0);
  });
});

describe("colour stylesheets", () => {
  it("repairs the listed chapters in both views and spares links, pictures and drawings", () => {
    const css = themeColorsCss(unitScope([2, 5]));
    expect(css).toContain(
      ':is(.pt-columns, .pt-scroll-chapter):is([data-unit="2"], [data-unit="5"]) a { color: var(--pt-link) !important; }',
    );
    expect(css).toContain(":not(a, svg, svg *) { color: inherit !important; }");
    expect(css).toContain(":not(img, hr, video, svg, svg *) { background: none !important; }");
  });

  it("gives a book that sets colours a white page with black text under its own rules", () => {
    const css = publisherColorsCss({ colorCss: ".book-content p { color: red; }", chapters: [] });
    expect(css).toContain("--paper: #fff;");
    expect(css.endsWith(".book-content p { color: red; }")).toBe(true);
    const inline = { html: '<p style="color: red">x</p>', text: "x", title: "" };
    expect(publisherColorsCss({ chapters: [inline] })).toContain("--paper: #fff;");
  });

  it("leaves a book with no colours on the theme", () => {
    expect(publisherColorsCss({ colorCss: "", chapters: [{ html: "<p>x</p>", text: "x", title: "" }] })).toBe(
      "",
    );
  });
});
