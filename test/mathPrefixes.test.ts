// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { openEpub } from "../src/book/epub.ts";
import { plainMathTags } from "../src/book/mathPrefixes.ts";
import { textBlocks } from "../src/export/text.ts";

const MATHML = "http://www.w3.org/1998/Math/MathML";
const CONTAINER =
  '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';
const PACKAGE =
  '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">lantern</dc:identifier><dc:title>Lantern Tales</dc:title></metadata><manifest><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/></spine></package>';

async function show(body: string, rootAttributes = "") {
  const files = {
    "META-INF/container.xml": CONTAINER,
    "book.opf": PACKAGE,
    "one.xhtml": `<html xmlns="http://www.w3.org/1999/xhtml"${rootAttributes}><head><title>Page</title></head><body>${body}</body></html>`,
  };
  const bytes = zipSync(
    Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])),
  );
  const book = await openEpub({ arrayBuffer: async () => new Uint8Array(bytes).buffer } as unknown as Blob);
  const holder = document.createElement("div");
  holder.innerHTML = book.chapters[0]!.html;
  return holder;
}

const fraction = (prefix: string, attributes = "") =>
  `<p>Speed is <${prefix}math${attributes}><${prefix}mfrac><${prefix}mi>s</${prefix}mi><${prefix}mi>t</${prefix}mi></${prefix}mfrac></${prefix}math> here.</p>`;

describe("an EPUB formula", () => {
  it.each([
    ["a prefix declared on the formula", fraction("m:", ` xmlns:m="${MATHML}"`), ""],
    ["a prefix declared on the page", fraction("mml:"), ` xmlns:mml='${MATHML}'`],
    ["a prefix that is never declared", fraction("m:"), ""],
    [
      "a prefix beside another default namespace",
      fraction("m:", ` xmlns="http://www.w3.org/1999/xhtml" xmlns:m="${MATHML}"`),
      "",
    ],
    ["no prefix, on a page that declares one", fraction("", ` xmlns="${MATHML}"`), ` xmlns:m="${MATHML}"`],
    ["no prefix", fraction("", ` xmlns="${MATHML}"`), ""],
  ])("written with %s is a fraction on the page and in text", async (_, body, rootAttributes) => {
    const holder = await show(body, rootAttributes);
    const drawn = holder.querySelector("math > mfrac");
    expect(drawn?.namespaceURI).toBe("http://www.w3.org/1998/Math/MathML");
    expect(Array.from(drawn!.children, (child) => child.outerHTML)).toEqual(["<mi>s</mi>", "<mi>t</mi>"]);
    expect(textBlocks(holder)).toEqual(["Speed is (s)/(t) here."]);
  });

  it("keeps an empty element empty on a page that is not valid XML", async () => {
    const holder = await show("<p>a<br>b <m:math><m:mi>x</m:mi><m:mspace/><m:mi>y</m:mi></m:math></p>");
    expect(holder.querySelector("math")?.innerHTML).toBe("<mi>x</mi><mspace></mspace><mi>y</mi>");
  });
});

describe("plainMathTags", () => {
  it("keeps the other attributes of a formula, also one with a > in it", () => {
    expect(
      plainMathTags(`<m:math xmlns:m="${MATHML}" display="block" alttext="a > b"><m:mi>a</m:mi></m:math>`),
    ).toBe(
      '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block" alttext="a > b"><mi>a</mi></math>',
    );
  });

  it("gives a formula with another default namespace only one namespace", () => {
    expect(
      plainMathTags(
        `<m:math xmlns="http://www.w3.org/1999/xhtml" xmlns:m="${MATHML}"><m:mi>a</m:mi></m:math>`,
      ),
    ).toBe('<math xmlns="http://www.w3.org/1998/Math/MathML"><mi>a</mi></math>');
  });

  it("leaves other prefixes alone", () => {
    const drawing = '<svg:svg xmlns:svg="http://www.w3.org/2000/svg"><svg:path d="M0 0"/></svg:svg>';
    expect(plainMathTags(`${drawing}<m:math><m:mi>a</m:mi></m:math>`)).toBe(
      `${drawing}<math xmlns="http://www.w3.org/1998/Math/MathML"><mi>a</mi></math>`,
    );
  });

  it("reads a file of unfinished formulas quickly", () => {
    expect(plainMathTags("<m:math ".repeat(80_000))).toHaveLength(3_920_000);
  });
});
