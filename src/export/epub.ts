import { zipSync } from "fflate";
import { escapeHtml, stripInvalidXml } from "./escape.ts";
import { knownLanguage } from "./language.ts";
import { placeFinder, rewriteLinks, type FindPlace, type LinkPlace } from "./links.ts";
import type { ExportBook, ExportTocItem } from "./model.ts";
import { plainRem } from "../book/bookRem.ts";
import { bodyCss, withoutDeadAddresses } from "./bookCss.ts";
import { parseBody } from "./dom.ts";
import {
  blobImageUrls,
  dropSessionMedia,
  fetchImages,
  hasSvg,
  imageExtension,
  rewriteImageSources,
  SVG_PICTURES,
  XLINK_HREF,
} from "./images.ts";
import type { FetchedImage } from "./images.ts";

const XHTML_NS = "http://www.w3.org/1999/xhtml";
const EPUB_NS = "http://www.idpf.org/2007/ops";
const XML_HEADER = '<?xml version="1.0" encoding="UTF-8"?>';

const CONTAINER_XML = `${XML_HEADER}
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`;

const chapterPath = (index: number) => `chapter-${index + 1}.xhtml`;

const placeHref = ({ chapter, anchor }: LinkPlace) =>
  anchor === undefined ? chapterPath(chapter) : `${chapterPath(chapter)}#${encodeURI(anchor)}`;

function chapterXhtml(title: string, html: string, language: string): string {
  const body = parseBody(html);
  for (const element of Array.from(body.querySelectorAll("*"))) {
    const kept = element.matches(SVG_PICTURES) ? XLINK_HREF : null;
    for (const name of element.getAttributeNames()) {
      if (name.includes(":") && name !== kept) element.removeAttribute(name);
    }
  }
  const serializer = new XMLSerializer();
  const content = Array.from(body.childNodes)
    .map((node) =>
      node instanceof Element ? serializer.serializeToString(node) : escapeHtml(node.textContent ?? ""),
    )
    .join("");
  const lang = escapeHtml(language);
  return stripInvalidXml(
    `${XML_HEADER}
<html xmlns="${XHTML_NS}" xml:lang="${lang}" lang="${lang}">
<head><meta charset="utf-8"/><title>${escapeHtml(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>${content}</body>
</html>
`,
  );
}

function navItems(items: ExportTocItem[], find: FindPlace): string {
  const entries = items.map((item) => {
    const label = escapeHtml(item.label);
    const place = find(item.chapter, item.anchor);
    const link = place ? `<a href="${escapeHtml(placeHref(place))}">${label}</a>` : `<span>${label}</span>`;
    const children = item.children.length ? navItems(item.children, find) : "";
    return `<li>${link}${children}</li>`;
  });
  return `<ol>${entries.join("")}</ol>`;
}

function hasLink(items: ExportTocItem[]): boolean {
  return items.some((item) => item.chapter !== null || hasLink(item.children));
}

function navXhtml(book: ExportBook, language: string, find: FindPlace): string {
  const items = hasLink(book.toc)
    ? book.toc
    : book.chapters.map((chapter, index) => ({ label: chapter.title, chapter: index, children: [] }));
  const lang = escapeHtml(language);
  return stripInvalidXml(
    `${XML_HEADER}
<html xmlns="${XHTML_NS}" xmlns:epub="${EPUB_NS}" xml:lang="${lang}" lang="${lang}">
<head><meta charset="utf-8"/><title>${escapeHtml(book.title)}</title></head>
<body><nav epub:type="toc" id="toc"><h1>${escapeHtml(book.title)}</h1>${navItems(items, find)}</nav></body>
</html>
`,
  );
}

interface ImageEntry {
  path: string;
  type: string;
  bytes: Uint8Array;
}

function packageOpf(
  book: ExportBook,
  identifier: string,
  language: string,
  modified: string,
  images: ImageEntry[],
  coverPath: string | null,
): string {
  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '<item id="style" href="style.css" media-type="text/css"/>',
    ...book.chapters.map(({ html }, index) => {
      const properties = hasSvg(html) ? ' properties="svg"' : "";
      return `<item id="ch${index + 1}" href="${chapterPath(index)}" media-type="application/xhtml+xml"${properties}/>`;
    }),
    ...images.map((image, index) => {
      const properties = image.path === coverPath ? ' properties="cover-image"' : "";
      return `<item id="img${index + 1}" href="${image.path}" media-type="${image.type}"${properties}/>`;
    }),
  ];
  const coverIndex = images.findIndex((image) => image.path === coverPath);
  const metadata = [
    `<dc:identifier id="uid">urn:uuid:${escapeHtml(identifier)}</dc:identifier>`,
    `<dc:title>${escapeHtml(book.title)}</dc:title>`,
    book.author ? `<dc:creator>${escapeHtml(book.author)}</dc:creator>` : "",
    `<dc:language>${escapeHtml(language)}</dc:language>`,
    `<meta property="dcterms:modified">${modified}</meta>`,
    coverIndex >= 0 ? `<meta name="cover" content="img${coverIndex + 1}"/>` : "",
  ].filter(Boolean);
  const spine = book.chapters.map((_, index) => `<itemref idref="ch${index + 1}"/>`);
  return stripInvalidXml(
    `${XML_HEADER}
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${escapeHtml(language)}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
${metadata.join("\n")}
</metadata>
<manifest>
${manifest.join("\n")}
</manifest>
<spine>
${spine.join("\n")}
</spine>
</package>
`,
  );
}

export async function buildEpub(source: ExportBook, signal?: AbortSignal): Promise<Uint8Array> {
  const book = { ...source, chapters: dropSessionMedia(source.chapters) };
  const language = knownLanguage(book.language) ?? "und";
  const find = placeFinder(book.chapters);
  const urls = book.chapters.flatMap((chapter) => blobImageUrls(chapter.html));
  if (book.coverUrl) urls.push(book.coverUrl);
  const fetched = await fetchImages(urls, signal);
  const paths = new Map<string, string>();
  const images: ImageEntry[] = [];
  const addImage = (url: string, image: FetchedImage, name: string) => {
    const path = `images/${name}.${imageExtension(image.type) ?? "bin"}`;
    paths.set(url, path);
    images.push({ path, type: image.type, bytes: image.bytes });
    return path;
  };
  const cover = book.coverUrl ? fetched.get(book.coverUrl) : undefined;
  const coverPath = book.coverUrl && cover ? addImage(book.coverUrl, cover, "cover") : null;
  for (const [url, image] of fetched) {
    if (!paths.has(url)) addImage(url, image, `image-${images.length + 1}`);
  }
  const resolve = (src: string) =>
    src.startsWith("blob:") ? (paths.get(src) ?? null) : src.startsWith("data:") ? src : null;
  const encoder = new TextEncoder();
  const text = (content: string) => encoder.encode(content);
  const files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    mimetype: [text("application/epub+zip"), { level: 0 }],
    "META-INF/container.xml": text(CONTAINER_XML),
    "OEBPS/content.opf": text(
      packageOpf(
        book,
        crypto.randomUUID(),
        language,
        new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
        images,
        coverPath,
      ),
    ),
    "OEBPS/nav.xhtml": text(navXhtml(book, language, find)),
    "OEBPS/style.css": text(plainRem(bodyCss(withoutDeadAddresses(book.css)))),
  };
  book.chapters.forEach((chapter, index) => {
    const html = rewriteLinks(rewriteImageSources(plainRem(chapter.html), resolve), find, placeHref);
    files[`OEBPS/${chapterPath(index)}`] = text(chapterXhtml(chapter.title, html, language));
  });
  for (const image of images) files[`OEBPS/${image.path}`] = image.bytes;
  return zipSync(files);
}
