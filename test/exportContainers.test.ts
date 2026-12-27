// @vitest-environment jsdom
import { unzipSync } from "fflate";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildEpub } from "../src/export/epub.ts";
import { buildHtmlDocument } from "../src/export/html.ts";
import { fetchBlobImage } from "../src/export/images.ts";
import type { ExportBook } from "../src/export/model.ts";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

function stubFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.startsWith("blob:ok")
        ? new Response(PNG, { headers: { "content-type": "image/png" } })
        : new Response(PNG, { status: 404, headers: { "content-type": "image/png" } }),
    ),
  );
}

afterEach(() => vi.unstubAllGlobals());

const book: ExportBook = {
  title: "A <b> & B",
  author: "Ann",
  language: "cs",
  css: "p { margin: 0 }",
  coverUrl: "blob:ok-cover",
  toc: [
    { label: "Uvod", chapter: 0, children: [{ label: "Pod", chapter: 1, children: [] }] },
    { label: "Konec", chapter: 1, children: [] },
  ],
  chapters: [
    { title: "One", html: '<p epub:type="x">Fish &amp; chips <img src="blob:ok-1" alt="a"></p>' },
    { title: "Two", html: '<p>Broken<br>line <img src="blob:gone"></p><script>x</script>' },
  ],
};

describe("buildHtmlDocument", () => {
  it("escapes the title and keeps text escaped", async () => {
    stubFetch();
    const html = await buildHtmlDocument(book);
    expect(html).toContain("<title>A &lt;b&gt; &amp; B</title>");
    expect(html).toContain("Fish &amp; chips");
    expect(html).not.toContain("<b>");
  });

  it("inlines blob images as data URLs and drops the ones that fail", async () => {
    stubFetch();
    const html = await buildHtmlDocument(book);
    expect(html).toContain('<img src="data:image/png;base64,iVBORwECAw==" alt="a">');
    expect(html).not.toContain("blob:");
    expect(html).toContain('class="pt-cover"');
  });

  it("names the language of the book, and none when it is unknown", async () => {
    stubFetch();
    expect(await buildHtmlDocument(book)).toContain('<html lang="cs">');
    expect(await buildHtmlDocument({ ...book, language: undefined })).toContain("<!DOCTYPE html>\n<html>\n");
  });

  it("keeps the book css inside the style element", async () => {
    stubFetch();
    const css = 'p::after { content: "</sty</stylele><i>x</i>" }';
    const html = await buildHtmlDocument({ ...book, css });
    expect(html.match(/<\/style/g)).toHaveLength(1);
    expect(html).toContain('content: "<\\/sty<\\/stylele><i>x<\\/i>"');
  });

  it("links the toc to the chapters", async () => {
    stubFetch();
    const html = await buildHtmlDocument(book);
    expect(html).toContain('<a href="#ch-0">Uvod</a>');
    expect(html).toContain('id="ch-1"');
  });
});

describe("buildEpub", () => {
  const read = async () => {
    stubFetch();
    const zip = await buildEpub(book);
    const files = unzipSync(zip);
    const text = (name: string) => new TextDecoder().decode(files[name]);
    return { zip, files, text };
  };

  it("starts with an uncompressed mimetype entry", async () => {
    const { zip, files } = await read();
    expect(Object.keys(files)[0]).toBe("mimetype");
    const view = new DataView(zip.buffer, zip.byteOffset);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint16(8, true)).toBe(0);
    expect(new TextDecoder().decode(zip.subarray(30, 30 + 8))).toBe("mimetype");
    expect(new TextDecoder().decode(zip.subarray(38, 38 + 20))).toBe("application/epub+zip");
  });

  it("points the container at the package file", async () => {
    const { text } = await read();
    expect(text("META-INF/container.xml")).toContain('full-path="OEBPS/content.opf"');
  });

  it("lists metadata, every chapter and every image in the package", async () => {
    const { text } = await read();
    const opf = new DOMParser().parseFromString(text("OEBPS/content.opf"), "application/xml");
    expect(opf.querySelector("parsererror")).toBeNull();
    const hrefs = Array.from(opf.querySelectorAll("manifest > item")).map((item) =>
      item.getAttribute("href"),
    );
    expect(hrefs).toEqual([
      "nav.xhtml",
      "style.css",
      "chapter-1.xhtml",
      "chapter-2.xhtml",
      "images/cover.png",
      "images/image-2.png",
    ]);
    expect(opf.querySelector("item[properties='cover-image']")?.getAttribute("href")).toBe(
      "images/cover.png",
    );
    expect(opf.querySelectorAll("spine > itemref")).toHaveLength(2);
    expect(opf.getElementsByTagName("dc:title")[0]?.textContent).toBe("A <b> & B");
    expect(opf.getElementsByTagName("dc:language")[0]?.textContent).toBe("cs");
    expect(opf.getElementsByTagName("dc:identifier")[0]?.textContent).toMatch(/^urn:uuid:[0-9a-f-]{36}$/);
    expect(opf.querySelector("meta[property='dcterms:modified']")?.textContent).toMatch(
      /^\d{4}-\d\d-\d\dT[\d:]+Z$/,
    );
  });

  it("marks a book of unknown language as undetermined", async () => {
    stubFetch();
    const files = unzipSync(await buildEpub({ ...book, language: undefined }));
    const file = (path: string) => new TextDecoder().decode(files[`OEBPS/${path}`]);
    expect(file("content.opf")).toContain("<dc:language>und</dc:language>");
    expect(file("content.opf")).toContain('xml:lang="und"');
    expect(file("nav.xhtml")).toContain('lang="und"');
    expect(file("chapter-1.xhtml")).toContain('lang="und"');
  });

  it("stores the image bytes under the manifest paths", async () => {
    const { files } = await read();
    expect(Array.from(files["OEBPS/images/image-2.png"] ?? [])).toEqual(Array.from(PNG));
  });

  it("builds a nav from the toc labels", async () => {
    const { text } = await read();
    const nav = new DOMParser().parseFromString(text("OEBPS/nav.xhtml"), "application/xml");
    expect(nav.querySelector("parsererror")).toBeNull();
    const labels = Array.from(nav.querySelectorAll("a")).map((link) => link.textContent);
    expect(labels).toEqual(["Uvod", "Pod", "Konec"]);
    expect(nav.querySelector("a")?.getAttribute("href")).toBe("chapter-1.xhtml");
  });

  it("falls back to chapter titles when the toc links nowhere", async () => {
    stubFetch();
    const files = unzipSync(await buildEpub({ ...book, toc: [] }));
    const nav = new TextDecoder().decode(files["OEBPS/nav.xhtml"]);
    expect(nav).toContain('<a href="chapter-2.xhtml">Two</a>');
  });

  it("writes every chapter as well-formed XHTML with local image paths", async () => {
    const { text } = await read();
    for (const name of ["OEBPS/chapter-1.xhtml", "OEBPS/chapter-2.xhtml"]) {
      const doc = new DOMParser().parseFromString(text(name), "application/xml");
      expect(doc.querySelector("parsererror")).toBeNull();
    }
    const first = text("OEBPS/chapter-1.xhtml");
    expect(first).toContain('src="images/image-2.png"');
    expect(first).not.toContain("epub:type");
    expect(text("OEBPS/chapter-2.xhtml")).not.toContain("<img");
  });
});

describe("fetchBlobImage", () => {
  it("sniffs the type from the bytes when the blob has none", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(PNG, { headers: { "content-type": "application/octet-stream" } })),
    );
    expect((await fetchBlobImage("blob:x"))?.type).toBe("image/png");
  });

  it("skips data that is not an image", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array([1, 2, 3]))),
    );
    expect(await fetchBlobImage("blob:x")).toBeNull();
  });
});
