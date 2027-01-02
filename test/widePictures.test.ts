// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { crowdsText, setWidePicturesApart } from "../src/reader/widePictures.ts";

describe("crowdsText", () => {
  it("is true when less than 8 em stays beside the picture", () => {
    expect(crowdsText(332, 371, 17)).toBe(true);
    expect(crowdsText(236, 371, 17)).toBe(true);
  });

  it("is false when 8 em or more stays beside the picture", () => {
    expect(crowdsText(235, 371, 17)).toBe(false);
    expect(crowdsText(183, 371, 17)).toBe(false);
  });

  it("follows the text size", () => {
    expect(crowdsText(183, 371, 24)).toBe(true);
  });

  it("leaves a picture of a first letter in its line, however narrow the page", () => {
    expect(crowdsText(71, 220, 24)).toBe(false);
  });

  it("leaves a picture that fills the line", () => {
    expect(crowdsText(371, 371, 17)).toBe(false);
  });
});

describe("setWidePicturesApart", () => {
  afterEach(() => document.body.replaceChildren());

  const page = (html: string) => {
    const root = document.createElement("div");
    root.style.cssText = "width: 371px; font-size: 17px";
    root.innerHTML = html;
    document.body.append(root);
    return root;
  };
  const styleOf = (root: Element, selector: string) => root.querySelector<HTMLElement>(selector)!.style;

  it("gives a wide floated figure the whole line, at its own width", () => {
    const root = page('<div id="f" style="float: right; width: 332.5px"><img></div><p>text</p>');
    expect(setWidePicturesApart(root)).toHaveLength(1);
    const style = styleOf(root, "#f");
    expect(style.width).toBe("332.5px");
    expect(style.marginLeft).toBe("calc(50% - 166px)");
    expect(style.marginRight).toBe("calc(50% - 166px)");
    expect(style.float).toBe("right");
  });

  it("counts the padding, border and margin of the picture", () => {
    const box = "padding: 0 20px; border: 5px solid; margin-left: 10px";
    const root = page(`<div id="f" style="float: left; width: 180px; ${box}"><img></div>`);
    expect(setWidePicturesApart(root)).toHaveLength(1);
    expect(styleOf(root, "#f").width).toBe("230px");
  });

  it("measures the line of the paragraph around an inline link", () => {
    const root = page(
      '<p style="width: 300px; font-size: 17px"><a style="display: inline"><img id="f" style="float: left; width: 200px"></a>text</p>',
    );
    expect(setWidePicturesApart(root)).toHaveLength(1);
  });

  it("leaves a picture with room beside it, one that does not float, and floated text", () => {
    const root = page(
      '<img style="float: left; width: 183px"><img style="width: 332px"><div style="float: left; width: 332px">note</div>',
    );
    const before = root.innerHTML;
    expect(setWidePicturesApart(root)).toEqual([]);
    expect(root.innerHTML).toBe(before);
  });

  it("leaves a picture in a flex row, where a float does nothing", () => {
    const root = page(
      '<div style="display: flex; width: 371px; font-size: 17px"><img style="float: left; width: 332px"></div>',
    );
    expect(setWidePicturesApart(root)).toEqual([]);
  });

  it("gives back the book's own style", () => {
    const root = page('<img style="float: left; width: 332px; margin-left: 3px">');
    const before = root.innerHTML;
    const undo = setWidePicturesApart(root);
    expect(root.innerHTML).not.toBe(before);
    for (const restore of undo) restore();
    expect(root.innerHTML).toBe(before);
  });
});
