// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { headingText } from "../src/book/headings.ts";

function headingOf(html: string): string | null {
  const heading = document.createElement("h2");
  heading.innerHTML = html;
  return headingText(heading);
}

describe("headingText", () => {
  it("puts a space where a line break splits the heading", () => {
    expect(headingOf("CHAPTER I<br/>The Boy")).toBe("CHAPTER I The Boy");
  });

  it("puts a space between two blocks", () => {
    expect(headingOf("<div>CHAPTER I</div><div>The Boy</div>")).toBe("CHAPTER I The Boy");
  });

  it("puts a space before a block that follows loose text", () => {
    expect(headingOf("CHAPTER I<p>The Boy</p>")).toBe("CHAPTER I The Boy");
  });

  it("keeps a word with an inline tag inside it whole", () => {
    expect(headingOf("<b>C</b>hapter <i>O</i>ne")).toBe("Chapter One");
  });

  it("leaves out comments and a heading that holds only breaks", () => {
    expect(headingOf("Chapter<!-- note --> One")).toBe("Chapter One");
    expect(headingOf("<br/><div></div>")).toBeNull();
  });
});
