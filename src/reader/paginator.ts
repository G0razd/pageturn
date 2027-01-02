import { t } from "../i18n/translate.ts";
import { HEADING_SELECTOR, headingText } from "../book/headings.ts";
import { headOnPage, pageHead, type PageHeading } from "../book/runningHeads.ts";
import type { ReflowBook } from "../book/types.ts";
import { charactersOf, embeddedFaces, loadBookFonts, type FontLoad } from "./bookFonts.ts";
import { inkedColumns, keptColumns, pageOfColumn } from "./blankPages.ts";
import { textRange } from "./textRange.ts";
import { setWidePicturesApart } from "./widePictures.ts";
import {
  PageMap,
  columnAt,
  columnCount,
  continuationOffset,
  hasRunningHeads,
  type PageGeometry,
  type PageRef,
} from "./layout.ts";
import type { PageSource } from "./bookEngine.ts";
import { paginationYieldEvery } from "../perf/policy.ts";

const IMAGE_TIMEOUT_MS = 4000;

async function settleImages(root: HTMLElement) {
  const images = Array.from(root.querySelectorAll("img"));
  if (images.length === 0) return;
  const wait = Promise.all(images.map((image) => image.decode().catch(() => undefined)));
  await Promise.race([wait, new Promise((resolve) => setTimeout(resolve, IMAGE_TIMEOUT_MS))]);
}

function applyColumns(element: HTMLElement, geometry: PageGeometry) {
  Object.assign(element.style, {
    width: `${geometry.contentWidth}px`,
    height: `${geometry.contentHeight}px`,
    columnWidth: `${geometry.contentWidth}px`,
    columnGap: `${geometry.gap}px`,
  });
  element.style.setProperty("--pt-content-h", `${geometry.contentHeight}px`);
}

function addOffset(columns: HTMLElement, height: number) {
  const offset = document.createElement("div");
  offset.className = "pt-offset";
  offset.style.height = `${height}px`;
  columns.prepend(offset);
  columns.classList.add("pt-continued");
}

function edgeMargin(start: Element | null, edge: "Top" | "Bottom"): number {
  let margin = 0;
  for (let node = start; node; node = edge === "Top" ? node.firstElementChild : node.lastElementChild) {
    const style = getComputedStyle(node);
    margin = Math.max(margin, parseFloat(style[`margin${edge}`]) || 0);
    if (parseFloat(style[`padding${edge}`]) > 0) break;
  }
  return margin;
}

function lastContentRect(columns: HTMLElement): DOMRect | undefined {
  for (let node = columns.lastChild; node; node = node.previousSibling) {
    const range = document.createRange();
    range.selectNode(node);
    const rect = Array.from(range.getClientRects())
      .filter((box) => box.height > 0)
      .at(-1);
    if (rect) return rect;
  }
  return undefined;
}

interface UnitEnd {
  height: number;
  margin: number;
}

export class Paginator {
  private readonly measure: HTMLDivElement;
  private readonly columns: HTMLDivElement;
  private loaded = -1;
  private offsets: number[] = [];
  private kept: number[][] = [];
  private readonly arranged: string[] = [];
  counts: number[] = [];
  headings: PageHeading[][] = [];
  map: PageMap = new PageMap([], 1);

  private readonly book: ReflowBook;
  readonly geometry: PageGeometry;

  private readonly yieldEvery: number;

  constructor(book: ReflowBook, geometry: PageGeometry, host: HTMLElement, light = false) {
    this.book = book;
    this.geometry = geometry;
    this.yieldEvery = paginationYieldEvery(light);
    this.measure = document.createElement("div");
    this.measure.className = "pt-measure";
    this.measure.setAttribute("aria-hidden", "true");
    this.columns = document.createElement("div");
    this.columns.className = "book-content pt-columns";
    if (book.language) this.columns.lang = book.language;
    applyColumns(this.columns, geometry);
    this.measure.append(this.columns);
    host.append(this.measure);
  }

  private async load(unit: number) {
    if (this.loaded === unit) return;
    this.columns.innerHTML = this.htmlOf(unit);
    this.columns.classList.remove("pt-continued");
    const offset = this.offsetOf(unit);
    if (offset) addOffset(this.columns, offset);
    this.loaded = unit;
    await settleImages(this.columns);
  }

  loadFonts(): Promise<FontLoad> {
    const { title, chapters, css } = this.book;
    const characters = charactersOf([title, ...chapters.map((chapter) => chapter.text)]);
    const style = getComputedStyle(this.columns);
    const ownFonts = style.getPropertyValue("--pt-font").trim() === "inherit";
    const embedded = ownFonts ? embeddedFaces(css, document.fonts) : [];
    return loadBookFonts(style.fontFamily, characters, undefined, undefined, embedded);
  }

  htmlOf(unit: number): string {
    return this.arranged[unit] ?? this.book.chapters[unit]!.html;
  }

  private arrangePictures(unit: number) {
    if (setWidePicturesApart(this.columns).length) this.arranged[unit] = this.columns.innerHTML;
  }

  offsetOf(unit: number): number {
    return this.offsets[unit] ?? 0;
  }

  columnOfPage(unit: number, page: number): number {
    return this.kept[unit]?.[page] ?? page;
  }

  private endOfUnit(lastColumn: number): UnitEnd {
    const origin = this.columns.getBoundingClientRect();
    const rect = lastContentRect(this.columns);
    if (!rect || this.columnOf(rect, origin) !== lastColumn)
      return { height: this.geometry.contentHeight, margin: 0 };
    return {
      height: rect.bottom - origin.top,
      margin: edgeMargin(this.columns.lastElementChild, "Bottom"),
    };
  }

  async paginate(isCancelled: () => boolean, onProgress: (done: number) => void): Promise<boolean> {
    const counts: number[] = [];
    const headings: PageHeading[][] = [];
    const kept: number[][] = [];
    const continued: boolean[] = [];
    let end: UnitEnd | null = null;
    this.offsets = [];
    for (let unit = 0; unit < this.book.chapters.length; unit++) {
      if (isCancelled()) return false;
      if (this.book.chapters[unit]!.repeatsCover) {
        kept.push([]);
        counts.push(0);
        headings.push([]);
        continued.push(false);
        continue;
      }
      await this.load(unit);
      this.arrangePictures(unit);
      const follows: UnitEnd | null = this.book.chapters[unit]!.continued ? end : null;
      continued.push(follows !== null);
      if (follows) {
        const before = edgeMargin(this.columns.firstElementChild, "Top");
        const offset = continuationOffset(
          follows.height,
          follows.margin,
          before,
          this.geometry.contentHeight,
        );
        this.offsets[unit] = offset;
        addOffset(this.columns, offset);
      }
      const columns = columnCount(this.columns.scrollWidth, this.geometry.contentWidth, this.geometry.gap);
      const filled = keptColumns(inkedColumns(this.columns, this.geometry, columns), follows !== null);
      const lastColumn = filled.at(-1);
      if (lastColumn === undefined) end = follows;
      else end = this.book.chapters[unit + 1]?.continued ? this.endOfUnit(lastColumn) : null;
      kept.push(filled);
      counts.push(filled.length);
      const origin = this.columns.getBoundingClientRect();
      const found = Array.from(this.columns.querySelectorAll(HEADING_SELECTOR)).map((heading) => ({
        text: headingText(heading),
        rect: heading.getBoundingClientRect(),
      }));
      headings.push(
        found.flatMap(({ text, rect }): [number, string][] =>
          text ? [[pageOfColumn(filled, this.columnOf(rect, origin)), text]] : [],
        ),
      );
      if (unit % this.yieldEvery === this.yieldEvery - 1) {
        onProgress(unit + 1);
        await new Promise((resolve) => setTimeout(resolve));
      }
    }
    this.kept = kept;
    this.counts = counts;
    this.headings = headings;
    this.map = new PageMap(counts, 1, continued);
    return true;
  }

  private columnOf(rect: DOMRect | undefined, origin = this.columns.getBoundingClientRect()): number {
    if (!rect) return 0;
    return columnAt(rect.left - origin.left, this.geometry.contentWidth, this.geometry.gap);
  }

  private pageAt(unit: number, rect: DOMRect | undefined): number {
    return this.map.index(unit, pageOfColumn(this.kept[unit] ?? [], this.columnOf(rect)));
  }

  async pageOfAnchor(unit: number, anchor: string): Promise<number> {
    await this.load(unit);
    const element = this.columns.querySelector(`#${CSS.escape(anchor)}`);
    const rect = element?.getClientRects()[0] ?? element?.getBoundingClientRect();
    return this.pageAt(unit, rect);
  }

  async pageOfText(unit: number, start: number, end: number): Promise<number> {
    await this.load(unit);
    const range = textRange(this.columns, start, end);
    return this.pageAt(unit, range?.getClientRects()[0]);
  }

  headAt(index: number, fallback: string[]): string {
    const ref = this.map.ref(index);
    if (!ref) return this.book.title;
    const { title, chapters } = this.book;
    const continued = chapters.map((chapter) => !!chapter.continued);
    return headOnPage({ title, fallback, headings: this.headings, continued }, ref.unit, ref.page);
  }

  destroy() {
    this.measure.remove();
  }
}

export interface ReflowSourceOptions {
  book: ReflowBook;
  paginator: Paginator;
  startPage: number;
  chapterTitles: string[];
  caseColor?: string;
  onFill?(): void;
}

export function reflowSource({
  book,
  paginator,
  startPage,
  chapterTitles,
  caseColor,
  onFill,
}: ReflowSourceOptions): PageSource {
  const { geometry, map } = paginator;
  const last = map.total;
  const count = map.total + 1;
  return {
    count,
    width: geometry.pageWidth,
    height: geometry.pageHeight,
    spread: geometry.spread,
    startPage,
    caseColor,
    isHard: (index) => index === 0 || index === last,
    pageClass: (index) =>
      index === 0 ? "pt-cover-page" : index === last ? "pt-end-page" : index % 2 ? "pt-left" : "pt-right",
    fill(index, element) {
      if (index === 0) {
        element.replaceChildren(coverPage(book));
        return;
      }
      if (index === last) {
        element.replaceChildren(endPage(book));
        return;
      }
      const refs = map.refs(index);
      if (!refs.length) return;
      const frame = document.createElement("div");
      frame.className = "pt-page-frame";
      element.style.setProperty("--page-pad", `${geometry.padX}px`);
      frame.style.padding = `${geometry.padTop}px ${geometry.padX}px ${geometry.padBottom}px`;

      const head = document.createElement("header");
      head.className = "pt-running-head";
      head.textContent = pageHead({
        title: book.title,
        author: book.author,
        chapter: paginator.headAt(index, chapterTitles),
        spread: geometry.spread,
        left: index % 2 === 1,
      });

      const viewport = document.createElement("div");
      viewport.className = "pt-viewport";
      viewport.style.width = `${geometry.contentWidth}px`;
      viewport.style.height = `${geometry.contentHeight}px`;

      for (const ref of refs) viewport.append(unitColumns(book, paginator, ref));

      const folio = document.createElement("footer");
      folio.className = "pt-folio";
      folio.textContent = String(index);

      if (hasRunningHeads(geometry)) frame.append(head, viewport, folio);
      else frame.append(viewport);
      element.replaceChildren(frame);
      onFill?.();
    },
  };
}

function unitColumns(book: ReflowBook, paginator: Paginator, { unit, page }: PageRef): HTMLElement {
  const { geometry } = paginator;
  const columns = document.createElement("div");
  columns.className = "book-content pt-columns";
  columns.dataset.unit = String(unit);
  if (book.language) columns.lang = book.language;
  applyColumns(columns, geometry);
  columns.style.transform = `translateX(${-paginator.columnOfPage(unit, page) * (geometry.contentWidth + geometry.gap)}px)`;
  columns.innerHTML = paginator.htmlOf(unit);
  const offset = paginator.offsetOf(unit);
  if (offset) addOffset(columns, offset);
  return columns;
}

function coverPage(book: ReflowBook): HTMLElement {
  const cover = document.createElement("div");
  cover.className = "pt-cover";
  if (book.coverUrl) {
    const image = document.createElement("img");
    image.src = book.coverUrl;
    image.alt = t("reader.coverAlt", { title: book.title });
    cover.append(image);
  } else {
    const title = document.createElement("h1");
    title.textContent = book.title;
    const author = document.createElement("p");
    author.textContent = book.author;
    cover.classList.add("pt-cover-text");
    cover.append(title, author);
  }
  return cover;
}

function endPage(book: ReflowBook): HTMLElement {
  const end = document.createElement("div");
  end.className = "pt-end";
  const mark = document.createElement("p");
  mark.className = "pt-end-mark";
  mark.textContent = "❦";
  const title = document.createElement("p");
  title.textContent = book.title;
  end.append(mark, title);
  return end;
}
