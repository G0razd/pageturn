// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { singleBreaks } from "../src/book/mobiBreaks.ts";

const VERSE =
  '<font size="2">How doth the little crocodile</font><br></br><font size="2">Improve his shining tail,</font><br></br><font size="2"> </font><br></br><font size="2">How cheerfully</font>';

const breaksIn = (html: string) =>
  new DOMParser().parseFromString(html, "text/html").querySelectorAll("br").length;

describe("singleBreaks", () => {
  it("gives a verse line written as <br></br> one break when it is read as HTML", () => {
    expect(breaksIn(VERSE)).toBe(6);
    expect(breaksIn(singleBreaks(VERSE))).toBe(3);
  });

  it("keeps the attributes of the break and takes any letter case", () => {
    expect(singleBreaks('a<BR clear="all"> </BR >b')).toBe('a<BR clear="all">b');
  });

  it("keeps breaks that stand on their own", () => {
    expect(singleBreaks("a<br><br/>b</br>c")).toBe("a<br><br/>b</br>c");
  });
});
