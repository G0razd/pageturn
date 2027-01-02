// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from "vitest";
import { sheetReader } from "../src/book/cssImports.ts";

class ParsedSheet {
  cssRules: CSSRuleList | null = null;
  replaceSync(css: string) {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    this.cssRules = style.sheet!.cssRules;
    style.remove();
  }
}

beforeAll(() => {
  vi.stubGlobal("CSSStyleSheet", ParsedSheet);
});

const FILES: Record<string, string> = {
  "blob:verse": ".verse { text-align: center; }",
  "blob:caps": ".caps { font-variant: small-caps; }",
  "blob:both": '@import "blob:verse"; @import "blob:caps"; p { margin: 0px; }',
  "blob:broken": ".a { color: red; } .b { margin: 0px;",
};

function reader() {
  const asked: string[] = [];
  const { expand, read } = sheetReader(async (url) => {
    asked.push(url);
    if (!(url in FILES)) throw new TypeError("Failed to fetch");
    return FILES[url]!;
  });
  return { expand, read, asked };
}

describe("a style sheet that imports another", () => {
  it.each([
    '"blob:verse"',
    "'blob:verse'",
    'url("blob:verse")',
    "url(blob:verse)",
    'url( "blob:verse" ) all',
  ])("has its text in place of @import %s", async (address) => {
    expect(await reader().expand(`@import ${address};\np { margin: 0 }`)).toBe(
      ".verse {text-align: center;}\np { margin: 0 }",
    );
  });

  it("keeps the order of several, after a charset and a comment", async () => {
    const css = '@charset "utf-8"; /* look */ @import "blob:caps"; @import "blob:verse"; p { margin: 0 }';
    expect(await reader().expand(css)).toBe(
      ".caps {font-variant: small-caps;}\n.verse {text-align: center;}\np { margin: 0 }",
    );
  });

  it("keeps the condition of the import", async () => {
    expect(await reader().expand('@import "blob:verse" screen and (min-width: 40em);')).toBe(
      "@media screen and (min-width: 40em) {\n.verse {text-align: center;}\n}",
    );
    expect(await reader().expand('@import "blob:verse" layer(base) print;')).toBe(
      "@media print {\n.verse {text-align: center;}\n}",
    );
  });

  it("takes what an imported sheet imports, and reads each file once", async () => {
    const { expand, read, asked } = reader();
    const css = await expand('@import "blob:both";');
    expect(css).toBe(".verse {text-align: center;}\n.caps {font-variant: small-caps;}\np {margin: 0px;}");
    await read("blob:both");
    await expand('@import "blob:verse";');
    expect(asked).toEqual(["blob:both", "blob:verse", "blob:caps"]);
  });

  it("is not swallowed by an imported sheet that never closes its last rule", async () => {
    expect(await reader().expand('@import "blob:broken"; p { margin: 0 }')).toBe(
      ".a {color: red;}\np { margin: 0 }",
    );
  });
});

describe("an import that cannot be used", () => {
  it.each(["https://fonts.example/a.css?x;y", "//fonts.example/a.css", "missing.css", "null"])(
    "is left out without asking for %s",
    async (address) => {
      const { expand, asked } = reader();
      expect(await expand(`@import url("${address}"); p { margin: 0 }`)).toBe("p { margin: 0 }");
      expect(asked).toEqual([]);
    },
  );

  it("is left out when its file cannot be read", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await reader().expand('@import "blob:gone"; p { margin: 0 }')).toBe("p { margin: 0 }");
    warn.mockRestore();
  });

  it("is left alone in a comment or after the first rule", async () => {
    for (const css of [
      '/* @import "blob:verse"; */ p { margin: 0 }',
      'p { margin: 0 } @import "blob:verse";',
    ])
      expect(await reader().expand(css)).toBe(css);
  });
});
