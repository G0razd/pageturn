// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { mathLine } from "../src/export/mathLine.ts";
import { parseBody } from "../src/export/dom.ts";

const line = (content: string) => mathLine(parseBody(`<math>${content}</math>`).querySelector("math")!);

const A_PLUS_B = "<mrow><mi>a</mi><mo>+</mo><mi>b</mi></mrow>";

describe("mathLine", () => {
  it.each([
    ["a fraction", "<mfrac><mi>a</mi><mi>b</mi></mfrac>", "(a)/(b)"],
    ["a power", "<msup><mi>a</mi><mi>b</mi></msup>", "a^b"],
    ["an index", "<msub><mi>a</mi><mi>b</mi></msub>", "a_b"],
    ["an index with a power", "<msubsup><mi>a</mi><mn>1</mn><mn>2</mn></msubsup>", "a_1^2"],
    ["a square root", "<msqrt><mi>a</mi></msqrt>", "sqrt(a)"],
    ["a square root of a row", "<msqrt><mi>a</mi><mo>+</mo><mi>b</mi></msqrt>", "sqrt(a+b)"],
    ["a cube root", "<mroot><mi>a</mi><mn>3</mn></mroot>", "root(3)(a)"],
    [
      "limits",
      "<munderover><mo>∑</mo><mrow><mi>i</mi><mo>=</mo><mn>1</mn></mrow><mi>n</mi></munderover><mi>i</mi>",
      "∑_(i=1)^n i",
    ],
    [
      "a limit below",
      "<munder><mi>lim</mi><mrow><mi>x</mi><mo>→</mo><mn>0</mn></mrow></munder><mi>x</mi>",
      "lim_(x→0) x",
    ],
    ["a label above", "<mover><mo>→</mo><mtext>heat</mtext></mover>", "→^heat"],
    ["a stack without a bar", '<mfrac linethickness="0"><mi>n</mi><mi>k</mi></mfrac>', "(n; k)"],
    [
      "a matrix",
      "<mo>[</mo><mtable><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr><mtr><mtd><mi>c</mi></mtd><mtd><mi>d</mi></mtd></mtr></mtable><mo>]</mo>",
      "[a b; c d]",
    ],
    ["fences by attribute", '<mfenced open="[" close=")"><mi>a</mi><mi>b</mi></mfenced>', "[a,b)"],
  ])("writes %s", (_, content, expected) => {
    expect(line(content)).toBe(expected);
  });

  it("puts brackets around a part of more than one sign, once", () => {
    expect(line(`<msup>${A_PLUS_B}<mrow><mo>−</mo><mn>1</mn></mrow></msup>`)).toBe("(a+b)^(−1)");
    expect(line("<msup><mrow><mo>(</mo><mi>a</mi><mo>)</mo></mrow><mn>2</mn></msup>")).toBe("(a)^2");
    expect(line("<msqrt><mfrac><mi>a</mi><mi>b</mi></mfrac></msqrt>")).toBe("sqrt((a)/(b))");
    expect(line("<mi>f</mi><mo>(</mo><mi>a</mi><msup><mo>)</mo><mn>2</mn></msup>")).toBe("f(a)^2");
  });

  it("keeps what follows a script, a fraction or a name apart from it", () => {
    expect(line("<msup><mi>x</mi><mn>2</mn></msup><mi>y</mi>")).toBe("x^2 y");
    expect(line("<mn>1</mn><mfrac><mn>1</mn><mn>2</mn></mfrac><mi>x</mi>")).toBe("1 (1)/(2) x");
    expect(line("<mn>2</mn><mi>sin</mi><mi>x</mi>")).toBe("2 sin x");
    expect(line("<mi>sin</mi><mo>\u2061</mo><mo>(</mo><mi>x</mi><mo>)</mo>")).toBe("sin(x)");
  });

  it("writes a prime and an accent without a power sign", () => {
    expect(line("<msup><mi>f</mi><mo>′</mo></msup>")).toBe("f′");
    expect(line("<mover><mi>x</mi><mo>¯</mo></mover>")).toBe("x¯");
  });

  it("leaves out an empty part", () => {
    expect(line("<msup><mi>a</mi><mrow></mrow></msup>")).toBe("a");
    expect(line("<mfrac><mi>a</mi><mrow></mrow></mfrac>")).toBe("a");
    expect(line("<msqrt></msqrt><mi>a</mi>")).toBe("a");
  });

  it("ignores the line breaks of the source", () => {
    expect(line("<mi>a</mi><mo> + </mo><mi>b</mi>")).toBe("a+b");
    expect(line("\n  <mfrac>\n    <mi> a </mi>\n    <mi>b</mi>\n  </mfrac>\n")).toBe("(a)/(b)");
  });

  it("keeps the text of an element it does not know, or one with parts missing", () => {
    expect(line("<munknown>a<mi>b</mi></munknown><mo>=</mo><mfrac><mi>c</mi></mfrac>")).toBe("ab=c");
  });

  it("leaves out the source annotation, also when only its text is left", () => {
    expect(
      line('<semantics><mi>a</mi><annotation encoding="application/x-tex">{a}</annotation></semantics>'),
    ).toBe("a");
    expect(line("<msup><mi>a</mi><mn>2</mn></msup>a^{2}")).toBe("a^2");
  });
});
