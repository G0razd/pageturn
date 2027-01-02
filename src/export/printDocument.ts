import { HEADING_SELECTOR, headingText } from "../book/headings.ts";
import { UNWRAPPED_TABLE_CSS } from "../book/layoutTables.ts";
import { SPLIT_ABOVE } from "../book/splitChapters.ts";
import { parseBody } from "./dom.ts";
import { escapeHtml, styleText } from "./escape.ts";
import { htmlTag, knownLanguage } from "./language.ts";
import { placeFinder, rewriteLinks, type LinkPlace } from "./links.ts";
import { tocWithFallback, type ExportBook, type ExportTocItem } from "./model.ts";
import { pageGeometry, type PageGeometry, type PrintOptions, type PrintSetup } from "./printOptions.ts";

export interface PrintSection {
  chapter: number;
  head: string;
  titled: boolean;
  html: string;
}

interface TocLine {
  label: string;
  href: string | null;
  children: TocLine[];
}

export interface PrintLabels {
  contents: string;
}

const TRUE_HEADINGS = "h1, h2, h3, h4";
const CHAPTER_CLASS = '[class~="chapter" i]';
const SECTION_START = `h1, h2, ${CHAPTER_CLASS}`;
const FALLBACK_FONT = 'Georgia, "Times New Roman", serif';
const MAX_HEAD = 60;
const TOC_DEPTH = 2;
const CONTENTS_HEAD = /^(table of )?contents$/i;

const FONT_STYLESHEET =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Literata:ital,opsz,wght@0,7..72,400..700;1,7..72,400..700&display=swap";

export function cssString(text: string): string {
  let out = "";
  for (const char of text.replace(/\s+/g, " ").trim()) {
    const code = char.codePointAt(0) ?? 0;
    if (char === '"' || char === "\\") out += `\\${char}`;
    else if (code < 0x20 || code === 0x7f || char === "<" || char === ">") out += `\\${code.toString(16)} `;
    else out += char;
  }
  return `"${out}"`;
}

export function bookHead(title: string): string {
  return shortHead(title.split(/\s+[/|]\s+|:\s+/)[0] ?? title);
}

export function shortHead(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const chars = Array.from(clean);
  return chars.length > MAX_HEAD
    ? `${chars
        .slice(0, MAX_HEAD - 1)
        .join("")
        .trimEnd()}…`
    : clean;
}

const hasContent = (nodes: Node[]) =>
  nodes.some(
    (node) =>
      !!node.textContent?.trim() ||
      (node instanceof Element && (node.matches("img, svg") || !!node.querySelector("img, svg"))),
  );

const withoutHeadings = (nodes: Node[]) =>
  nodes.filter((node) => !(node instanceof Element && node.matches(TRUE_HEADINGS)));

function firstHeading(nodes: Node[]): string | null {
  for (const node of nodes) {
    if (!(node instanceof Element)) continue;
    for (const selector of [TRUE_HEADINGS, HEADING_SELECTOR]) {
      for (const candidate of [node, ...node.querySelectorAll(selector)]) {
        if (!candidate.matches(selector)) continue;
        const text = headingText(candidate);
        if (text) return text;
      }
    }
  }
  return null;
}

function unwrap(body: Element): { container: Element; wrappers: Element[] } {
  const wrappers: Element[] = [];
  let container = body;
  while (container.children.length === 1) {
    const only = container.children[0]!;
    const looseText = Array.from(container.childNodes).some(
      (node) => node.nodeType === Node.TEXT_NODE && !!node.textContent?.trim(),
    );
    if (looseText || only.matches(SECTION_START)) break;
    wrappers.push(only);
    container = only;
  }
  return { container, wrappers };
}

function wrapNodes(nodes: Node[], wrappers: Element[]): string {
  const holder = document.createElement("div");
  let target: Element = holder;
  for (const wrapper of wrappers) {
    const clone = wrapper.cloneNode(false) as Element;
    target.append(clone);
    target = clone;
  }
  target.append(...nodes);
  return holder.innerHTML;
}

export function printSections(book: ExportBook): PrintSection[] {
  const sections: PrintSection[] = [];
  let previous = bookHead(book.title);
  const bodies = book.chapters.map((chapter) => parseBody(chapter.html));
  const oneTitle = bodies.reduce((total, body) => total + body.querySelectorAll("h1").length, 0) === 1;
  book.chapters.forEach((chapter, index) => {
    const { container, wrappers } = unwrap(bodies[index]!);
    const hasTop = Array.from(container.children).some((child) => child.matches("h1"));
    const holdsBook = hasTop && oneTitle && chapter.html.length > SPLIT_ABOVE;
    const level = hasTop && !holdsBook ? "h1" : "h2";
    const start = `${level}, ${CHAPTER_CLASS}`;
    const groups: Node[][] = [[]];
    for (const node of Array.from(container.childNodes)) {
      const current = groups[groups.length - 1]!;
      if (
        node instanceof Element &&
        node.matches(start) &&
        hasContent(holdsBook ? withoutHeadings(current) : current)
      )
        groups.push([node]);
      else current.push(node);
    }
    const unitHead = chapter.head ?? chapter.title;
    groups.forEach((nodes, part) => {
      const heading = firstHeading(nodes);
      const head = heading ?? (part === 0 ? unitHead : previous);
      previous = head;
      sections.push({
        chapter: index,
        head: shortHead(head),
        titled: !!heading,
        html: wrapNodes(nodes, wrappers),
      });
    });
  });
  return sections;
}

const mm = (value: number) => `${+value.toFixed(2)}mm`;

const sectionPage = (index: number) => `pt-s${index}`;

const NO_MARGIN_BOXES =
  "@top-left { content: none; } @top-right { content: none; } @bottom-center { content: none; }";

export function printPageCss(
  options: PrintOptions,
  geometry: PageGeometry,
  title: string,
  heads: string[],
  font: string,
): string {
  const { width, height, top, inner, outer, bottom } = geometry;
  const box = `font: italic 8.5pt/1.2 ${font === "inherit" ? FALLBACK_FONT : font}; color: #555;`;
  const rules = [
    `@page { size: ${mm(width)} ${mm(height)}; margin: ${mm(top)} ${mm(outer)} ${mm(bottom)} ${mm(inner)}; }`,
    `@page :left { margin-left: ${mm(outer)}; margin-right: ${mm(inner)}; }`,
  ];
  if (options.header) {
    rules.push(
      `@page { @top-left { ${box} vertical-align: bottom; padding-bottom: 4mm; } @top-right { ${box} vertical-align: bottom; padding-bottom: 4mm; } }`,
      `@page :left { @top-left { content: ${cssString(bookHead(title))}; } }`,
      ...heads.map(
        (head, index) => `@page ${sectionPage(index)}:right { @top-right { content: ${cssString(head)}; } }`,
      ),
    );
  }
  if (options.footer) {
    rules.push(
      `@page { @bottom-center { content: counter(page); ${box} font-style: normal; vertical-align: top; padding-top: 4mm; } }`,
    );
  }
  rules.push(`@page pt-front { ${NO_MARGIN_BOXES} }`, `@page pt-cover { margin: 0; ${NO_MARGIN_BOXES} }`);
  return rules.join("\n");
}

export function printBodyCss(
  setup: PrintSetup,
  geometry: PageGeometry,
  language: string | undefined,
): string {
  const { font, lineHeight, paragraphSpacing, justify, hyphenate } = setup.typography;
  const hyphens = hyphenate && knownLanguage(language) ? "auto" : "manual";
  const contentHeight = geometry.height - geometry.top - geometry.bottom - 2;
  return `
html, body { margin: 0; padding: 0; background: #fff; color: #000; }
body { font-family: ${font}; }
.book-content { --pt-font-size: ${geometry.fontSize}pt; font-family: ${font}; font-size: var(--pt-font-size); line-height: ${lineHeight}; text-align: ${justify ? "justify" : "start"}; hyphens: ${hyphens}; -webkit-hyphens: ${hyphens}; overflow-wrap: break-word; font-optical-sizing: auto; }
.book-content p { margin: 0 0 ${paragraphSpacing}em; orphans: 3; widows: 3; }
.book-content h1, .book-content h2, .book-content h3, .book-content h4 { font-family: ${font}; line-height: 1.25; text-align: center; text-wrap: balance; margin: 1.2em 0 0.8em; break-after: avoid; hyphens: manual; }
.book-content img, .book-content svg { max-width: 100%; max-height: ${mm(contentHeight)}; height: auto; object-fit: contain; break-inside: avoid; }
.book-content figure { break-inside: avoid; }
.book-content br + br + br { display: none; }
.book-content table { border-collapse: collapse; max-width: 100%; }
${UNWRAPPED_TABLE_CSS}
.book-content blockquote { margin: 0.8em 0 0.8em 1.2em; }
.book-content a { color: inherit; text-decoration: none; }
.pt-print-section { break-before: page; }
.pt-print-cover { page: pt-cover; height: ${mm(geometry.height - 1)}; background: #fff; break-after: page; }
.pt-print-cover img { display: block; width: 100%; height: 100%; object-fit: contain; object-position: center; }
.pt-print-front { page: pt-front; break-after: page; }
.pt-print-titlepage { text-align: center; padding-top: ${mm(contentHeight * 0.3)}; }
.pt-print-titlepage h1 { font-size: 2.2em; line-height: 1.2; margin: 0 0 0.6em; text-wrap: balance; }
.pt-print-titlepage p { font-size: 1.25em; margin: 0; }
.pt-print-toc { font-size: ${geometry.fontSize}pt; line-height: 1.5; }
.pt-print-toc h2 { text-align: center; font-size: 1.5em; margin: 0 0 1.2em; }
.pt-print-toc ol { list-style: none; margin: 0; padding: 0; }
.pt-print-toc ol ol { padding-inline-start: 1.5em; }
.pt-print-toc li { margin: 0.2em 0; break-inside: avoid; }
.pt-print-toc a { color: inherit; text-decoration: none; }
`;
}

function tocMarkup(lines: TocLine[], depth = 1): string {
  if (!lines.length || depth > TOC_DEPTH) return "";
  const entries = lines.map((line) => {
    const label = escapeHtml(line.label);
    const link = line.href ? `<a href="${escapeHtml(line.href)}">${label}</a>` : label;
    return `<li>${link}${tocMarkup(line.children, depth + 1)}</li>`;
  });
  return `<ol>${entries.join("")}</ol>`;
}

const countLines = (lines: TocLine[]): number =>
  lines.reduce((total, line) => total + 1 + countLines(line.children), 0);

function sectionHref(sections: PrintSection[], { chapter, anchor }: LinkPlace): string {
  return `#${anchor ?? sectionPage(sections.findIndex((section) => section.chapter === chapter))}`;
}

export function printTocLines(book: ExportBook, sections: PrintSection[], contents: string): TocLine[] {
  const isContents = (label: string) =>
    CONTENTS_HEAD.test(label.trim()) || label.trim().toLowerCase() === contents.trim().toLowerCase();
  const fromSections: TocLine[] = [];
  sections.forEach((section, index) => {
    if (!section.titled || isContents(section.head) || fromSections.at(-1)?.label === section.head) return;
    fromSections.push({ label: section.head, href: `#${sectionPage(index)}`, children: [] });
  });
  const find = placeFinder(book.chapters);
  const hrefOf = ({ chapter, anchor }: ExportTocItem) => {
    const place = find(chapter, anchor);
    return place && sectionHref(sections, place);
  };
  const fromBook = (items: ExportTocItem[]): TocLine[] =>
    items
      .filter((item) => !isContents(item.label))
      .map((item) => ({ label: item.label, href: hrefOf(item), children: fromBook(item.children) }));
  const bookLines = fromBook(tocWithFallback(book));
  return fromSections.length > countLines(bookLines) ? fromSections : bookLines;
}

function frontMatter(book: ExportBook): string[] {
  const title = `<h1>${escapeHtml(book.title)}</h1>${book.author ? `<p>${escapeHtml(book.author)}</p>` : ""}`;
  return [
    book.coverUrl ? `<div class="pt-print-cover"><img alt="" src="${escapeHtml(book.coverUrl)}"></div>` : "",
    `<div class="pt-print-front pt-print-titlepage">${title}</div>`,
  ].filter(Boolean);
}

function sectionMarkup(section: PrintSection, index: number): string {
  const page = sectionPage(index);
  return `<section class="pt-print-section" id="${page}" style="page: ${page}">${section.html}</section>`;
}

export function documentHead(book: ExportBook, css: string): string {
  return [
    "<!DOCTYPE html>",
    htmlTag(book.language),
    "<head>",
    '<meta charset="utf-8">',
    `<title>${escapeHtml(book.title)}</title>`,
    `<link rel="stylesheet" href="${FONT_STYLESHEET}">`,
    `<style>${styleText(css)}</style>`,
    "</head>",
  ].join("\n");
}

export function buildPrintDocument(book: ExportBook, setup: PrintSetup, labels: PrintLabels): string {
  if (book.pageImages) return buildPagesDocument(book.title, book.pageImages, setup.options);
  const geometry = pageGeometry(setup.options);
  const sections = printSections(book);
  const find = placeFinder(book.chapters);
  const css = [
    printPageCss(
      setup.options,
      geometry,
      book.title,
      sections.map((section) => section.head),
      setup.typography.font,
    ),
    printBodyCss(setup, geometry, book.language),
    book.css,
  ].join("\n");
  const toc = setup.options.toc ? tocMarkup(printTocLines(book, sections, labels.contents)) : "";
  return [
    documentHead(book, css),
    "<body>",
    ...frontMatter(book),
    toc ? `<nav class="pt-print-front pt-print-toc"><h2>${escapeHtml(labels.contents)}</h2>${toc}</nav>` : "",
    '<div class="book-content">',
    ...sections.map((section, index) =>
      sectionMarkup(
        { ...section, html: rewriteLinks(section.html, find, (place) => sectionHref(sections, place)) },
        index,
      ),
    ),
    "</div>",
    "</body>",
    "</html>",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildPagesDocument(title: string, images: string[], options: PrintOptions): string {
  const { width, height } = pageGeometry(options);
  const css = `@page { size: ${mm(width)} ${mm(height)}; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
.pt-print-page { height: ${mm(height - 1)}; break-after: page; }
.pt-print-page img { display: block; width: 100%; height: 100%; object-fit: contain; }`;
  return [
    "<!DOCTYPE html>",
    "<html>",
    "<head>",
    '<meta charset="utf-8">',
    `<title>${escapeHtml(title)}</title>`,
    `<style>${css}</style>`,
    "</head>",
    "<body>",
    ...images.map((src) => `<div class="pt-print-page"><img alt="" src="${escapeHtml(src)}"></div>`),
    "</body>",
    "</html>",
    "",
  ].join("\n");
}
