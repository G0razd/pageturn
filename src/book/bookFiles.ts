import DOMPurify from "dompurify";
import { sniffImageType } from "../export/images.ts";
import { decodeText } from "./text.ts";
import type { ReflowBook } from "./types.ts";

const SVG_TYPE = "image/svg+xml";
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const INERT_TYPE = "application/octet-stream";
const MEDIA_TYPE = /^(?:image|audio|video|font)\/[\w.-]+$/;
const FILE_URL = /blob:[\w:/.[\]-]+/g;
const SNIFFED_BYTES = 16;

function plainSvgRoot(markup: string): Element | null {
  const parse = (xml: string) => new DOMParser().parseFromString(xml, SVG_TYPE).documentElement;
  const root = parse(markup);
  if (root.namespaceURI !== SVG_NAMESPACE || root.localName !== "svg") return null;
  const prefix = root.lookupPrefix(SVG_NAMESPACE);
  if (!prefix) return root;
  const plain = new XMLSerializer()
    .serializeToString(root)
    .replaceAll(`<${prefix}:`, "<")
    .replaceAll(`</${prefix}:`, "</");
  return parse(root.prefix ? plain.replaceAll(`xmlns:${prefix}=`, "xmlns=") : plain);
}

function unwrapCharacterData(root: Element) {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_CDATA_SECTION);
  const sections: CDATASection[] = [];
  while (walker.nextNode()) sections.push(walker.currentNode as CDATASection);
  for (const section of sections) section.replaceWith(section.data);
}

export function inertSvg(markup: string): string | null {
  const root = plainSvgRoot(markup);
  if (!root) return null;
  unwrapCharacterData(root);
  DOMPurify.sanitize(root, {
    IN_PLACE: true,
    USE_PROFILES: { svg: true, svgFilters: true, html: true },
    ADD_TAGS: ["use", "foreignobject"],
    HTML_INTEGRATION_POINTS: { foreignobject: true, desc: true, title: true },
    SANITIZE_DOM: false,
  });
  for (const use of Array.from(root.getElementsByTagNameNS(SVG_NAMESPACE, "use")))
    for (const { name, value } of Array.from(use.attributes))
      if (/href$/i.test(name) && !value.trim().startsWith("#")) use.removeAttribute(name);
  return new XMLSerializer().serializeToString(root);
}

export const isInertType = (type: string) => MEDIA_TYPE.test(type);

export async function inertFile(file: Blob): Promise<Blob> {
  if (isInertType(file.type)) return file;
  if (file.type.startsWith(SVG_TYPE)) {
    try {
      const svg = inertSvg(decodeText(new Uint8Array(await file.arrayBuffer())));
      if (svg !== null) return new Blob([svg], { type: SVG_TYPE });
    } catch (error) {
      console.warn("Book picture ignored", error);
    }
    return file.slice(0, file.size, INERT_TYPE);
  }
  const head = new Uint8Array(await file.slice(0, SNIFFED_BYTES).arrayBuffer());
  return file.slice(0, file.size, sniffImageType(head) ?? INERT_TYPE);
}

async function inertUrl(url: string): Promise<string> {
  const response = await fetch(url);
  if (isInertType(response.headers.get("content-type") ?? "")) {
    await response.body?.cancel();
    return url;
  }
  const inert = URL.createObjectURL(await inertFile(await response.blob()));
  URL.revokeObjectURL(url);
  return inert;
}

export async function withInertFiles(book: ReflowBook): Promise<ReflowBook> {
  const { coverUrl, css, colorCss, fontCss, lineCss, chapters } = book;
  const texts = [coverUrl, css, colorCss, fontCss, lineCss, ...chapters.map(({ html }) => html)];
  const found = new Set(texts.flatMap((text) => text?.match(FILE_URL) ?? []));
  const inert = new Map<string, string>();
  for (const url of found) {
    try {
      inert.set(url, await inertUrl(url));
    } catch {
      inert.set(url, url);
    }
  }
  const changed = Array.from(inert).filter(([url, safe]) => url !== safe);
  if (!changed.length) return book;
  const rewrite = <Text extends string | undefined>(text: Text) =>
    text?.replace(FILE_URL, (url) => inert.get(url) ?? url) as Text;
  return {
    ...book,
    coverUrl: rewrite(coverUrl),
    css: rewrite(css),
    colorCss: rewrite(colorCss),
    fontCss: rewrite(fontCss),
    lineCss: rewrite(lineCss),
    chapters: chapters.map((chapter) => ({ ...chapter, html: rewrite(chapter.html) })),
    destroy() {
      for (const [, safe] of changed) URL.revokeObjectURL(safe);
      book.destroy();
    },
  };
}
