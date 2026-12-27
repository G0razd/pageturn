// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { inertFile, inertSvg, isInertType, withInertFiles } from "../src/book/bookFiles.ts";
import type { ReflowBook } from "../src/book/types.ts";

const SVG = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"';

const nodeBuffer = await vi.importActual<{ Blob: typeof Blob }>("node:buffer");
vi.stubGlobal("Blob", nodeBuffer.Blob);

describe("inertSvg", () => {
  it("removes everything that can run a script", () => {
    const svg = inertSvg(
      `<?xml version="1.0"?><?xml-stylesheet type="text/xsl" href="evil.xsl"?><svg ${SVG} onload="evil()">
        <script>evil()</script><script xmlns="http://www.w3.org/1999/xhtml">evil()</script>
        <a href="javascript:evil()"><path d="M0 0h9" onclick="evil()"/></a>
        <foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" srcdoc="evil"/></foreignObject>
        <set attributeName="href" to="javascript:evil()"/></svg>`,
    );
    expect(svg).toContain('<path d="M0 0h9"/>');
    expect(svg).not.toMatch(/evil|script|iframe/i);
  });

  it("keeps what an ordinary drawing is made of", () => {
    const svg = inertSvg(
      `<svg ${SVG} viewBox="0 0 9 9"><style><![CDATA[.a > .b { fill: red }]]></style><defs>
        <linearGradient id="title"><stop offset="0"/></linearGradient><path id="p" d="M0 0h9"/></defs>
        <use xlink:href="#p" fill="url(#title)"/><image xlink:href="data:image/png;base64,AA=="/></svg>`,
    );
    for (const part of [
      'viewBox="0 0 9 9"',
      ".a &gt; .b { fill: red }",
      '<linearGradient id="title">',
      'xlink:href="#p" fill="url(#title)"',
      'xlink:href="data:image/png;base64,AA=="',
    ])
      expect(svg).toContain(part);
  });

  it("lets a drawing reuse only its own parts", () => {
    const svg = inertSvg(`<svg ${SVG}><use href="other.svg#x"/><use xlink:href="/other.svg#x"/></svg>`);
    expect(svg).toContain("<use/><use/>");
  });

  it("keeps a drawing whose tags carry a prefix", () => {
    const svg = inertSvg('<s:svg xmlns:s="http://www.w3.org/2000/svg"><s:path d="M0 0h9"/></s:svg>');
    expect(svg).toBe('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h9"/></svg>');
  });

  it("keeps prefixed shapes in a drawing without a prefix of its own", () => {
    const svg = inertSvg(`<svg ${SVG} xmlns:s="http://www.w3.org/2000/svg"><s:path d="M0 0h9"/></svg>`);
    expect(svg).toContain('<path d="M0 0h9"/>');
  });

  it("keeps a label written as HTML", () => {
    const svg = inertSvg(
      `<svg ${SVG}><foreignObject width="9" height="9"><div xmlns="http://www.w3.org/1999/xhtml" onclick="evil()">Label<img src="x" onerror="evil()"/></div></foreignObject></svg>`,
    );
    expect(svg).toContain(
      '<foreignObject width="9" height="9"><div xmlns="http://www.w3.org/1999/xhtml">Label',
    );
    expect(svg).not.toContain("evil");
  });

  it("refuses a file that is not a drawing", () => {
    expect(inertSvg('<html xmlns="http://www.w3.org/1999/xhtml"/>')).toBeNull();
    expect(inertSvg("<svg")).toBeNull();
  });
});

describe("inertFile", () => {
  const typeOf = async (bytes: BlobPart, type: string) => (await inertFile(new Blob([bytes], { type }))).type;

  it("lets only plain media types through", () => {
    expect(isInertType("image/png")).toBe(true);
    expect(isInertType("font/woff2")).toBe(true);
    for (const type of ["", "text/html", "image/svg+xml", "image/x+xml", "image/png;a=b"])
      expect(isInertType(type)).toBe(false);
  });

  it("gives a page posing as a picture a type no browser opens as a page", async () => {
    expect(await typeOf("<html></html>", "text/html")).toBe("application/octet-stream");
    expect(await typeOf("<html></html>", "")).toBe("application/octet-stream");
    expect(await typeOf("<html/>", "image/svg+xml")).toBe("application/octet-stream");
  });

  it("names the type of an untyped picture", async () => {
    expect(await typeOf(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "")).toBe("image/jpeg");
  });

  it("cleans a drawing and keeps its type", async () => {
    const file = await inertFile(new Blob([`<svg ${SVG}><script/></svg>`], { type: "image/svg+xml" }));
    expect(file.type).toBe("image/svg+xml");
    expect(await file.text()).toMatch(/^<svg [^>]*\/>$/);
  });
});

describe("withInertFiles", () => {
  it("replaces only the unsafe files, everywhere the book shows them", async () => {
    const types: Record<string, string> = { "blob:x/page": "text/html", "blob:x/photo": "image/png" };
    vi.stubGlobal(
      "fetch",
      async (url: string) => new Response("x", { headers: { "content-type": types[url]! } }),
    );
    const revoked: string[] = [];
    URL.createObjectURL = () => "blob:x/safe";
    URL.revokeObjectURL = (url) => void revoked.push(url);
    let destroyed = false;
    const book: ReflowBook = {
      kind: "reflow",
      format: "epub",
      title: "",
      author: "",
      coverUrl: "blob:x/page",
      css: 'p { background: url("blob:x/page") }',
      chapters: [{ html: '<img src="blob:x/page"><img src="blob:x/photo">', text: "", title: "" }],
      toc: [],
      destroy: () => void (destroyed = true),
    };

    const safe = await withInertFiles(book);
    expect(safe.coverUrl).toBe("blob:x/safe");
    expect(safe.css).toBe('p { background: url("blob:x/safe") }');
    expect(safe.chapters[0]!.html).toBe('<img src="blob:x/safe"><img src="blob:x/photo">');
    expect(revoked).toEqual(["blob:x/page"]);

    safe.destroy();
    expect(revoked).toEqual(["blob:x/page", "blob:x/safe"]);
    expect(destroyed).toBe(true);
  });
});
