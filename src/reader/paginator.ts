import { t } from "../i18n/translate.ts";
import { HEADING_SELECTOR, headingText } from "../book/headings.ts";
import type { ReflowBook } from "../book/types.ts";
import { charactersOf, loadBookFonts, type FontLoad } from "./bookFonts.ts";
import { textRange } from "./textRange.ts";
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

export class Paginator {
  private readonly measure: HTMLDivElement;
  private readonly columns: HTMLDivElement;
  private loaded = -1;
  private offsets: number[] = [];
  counts: number[] = [];
  headings: [page: number, text: string][][] = [];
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
    this.columns.innerHTML = this.book.chapters[unit]!.html;
    this.columns.classList.remove("pt-continued");
    const offset = this.offsetOf(unit);
    if (offset) addOffset(this.columns, offset);
    this.loaded = unit;
    await settleImages(this.columns);
  }

  loadFonts(): Promise<FontLoad> {
    const { title, chapters } = this.book;
    const characters = charactersOf([title, ...chapters.map((chapter) => chapter.text)]);
    return loadBookFonts(getComputedStyle(this.columns).fontFamily, characters);
  }

  offsetOf(unit: number): number {
    return this.offsets[unit] ?? 0;
  }

  private endOfUnit(): { page: number; height: number; margin: number } {
    const origin = this.columns.getBoundingClientRect();
    const rect = lastContentRect(this.columns);
    return {
      page: this.columnOf(rect, origin),
      height: rect ? rect.bottom - origin.top : 0,
      margin: edgeMargin(this.columns.lastElementChild, "Bottom"),
    };
  }

  async paginate(isCancelled: () => boolean, onProgress: (done: number) => void): Promise<boolean> {
    const counts: number[] = [];
    const headings: [number, string][][] = [];
    const continued = this.book.chapters.map((chapter) => chapter.continued === true);
    let end = { page: 0, height: 0, margin: 0 };
    this.offsets = [];
    for (let unit = 0; unit < this.book.chapters.length; unit++) {
      if (isCancelled()) return false;
      await this.load(unit);
      if (continued[unit]) {
        const before = edgeMargin(this.columns.firstElementChild, "Top");
        const offset = continuationOffset(end.height, end.margin, before, this.geometry.contentHeight);
        this.offsets[unit] = offset;
        addOffset(this.columns, offset);
      }
      let pages = columnCount(this.columns.scrollWidth, this.geometry.contentWidth, this.geometry.gap);
      if (continued[unit + 1]) {
        end = this.endOfUnit();
        pages = end.page + 1;
      }
      counts.push(pages);
      const origin = this.columns.getBoundingClientRect();
      const found = Array.from(this.columns.querySelectorAll(HEADING_SELECTOR)).map((heading) => ({
        text: headingText(heading),
        rect: heading.getBoundingClientRect(),
      }));
      headings.push(
        found.flatMap(({ text, rect }): [number, string][] =>
          text ? [[this.columnOf(rect, origin), text]] : [],
        ),
      );
      if (unit % this.yieldEvery === this.yieldEvery - 1) {
        onProgress(unit + 1);
        await new Promise((resolve) => setTimeout(resolve));
      }
    }
    this.counts = counts;
    this.headings = headings;
    this.map = new PageMap(counts, 1, continued);
    return true;
  }

  private columnOf(rect: DOMRect | undefined, origin = this.columns.getBoundingClientRect()): number {
    if (!rect) return 0;
    return columnAt(rect.left - origin.left, this.geometry.contentWidth, this.geometry.gap);
  }

  async pageOfAnchor(unit: number, anchor: string): Promise<number> {
    await this.load(unit);
    const element = this.columns.querySelector(`#${CSS.escape(anchor)}`);
    const rect = element?.getClientRects()[0] ?? element?.getBoundingClientRect();
    return this.map.index(unit, this.columnOf(rect));
  }

  async pageOfText(unit: number, start: number, end: number): Promise<number> {
    await this.load(unit);
    const range = textRange(this.columns, start, end);
    return this.map.index(unit, this.columnOf(range?.getClientRects()[0]));
  }

  headAt(index: number, fallback: string[]): string {
    const ref = this.map.ref(index);
    if (!ref) return this.book.title;
    let head = this.headBefore(ref.unit) ?? fallback[ref.unit] ?? this.book.title;
    for (const [page, text] of this.headings[ref.unit] ?? []) {
      if (page > ref.page) break;
      head = text;
    }
    return head;
  }

  private headBefore(unit: number): string | undefined {
    if (!this.book.chapters[unit]?.continued) return undefined;
    return this.headings[unit - 1]?.at(-1)?.[1] ?? this.headBefore(unit - 1);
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
}

export function reflowSource({ book, paginator, startPage, chapterTitles }: ReflowSourceOptions): PageSource {
  const { geometry, map } = paginator;
  const last = map.total;
  const count = map.total + 1;
  return {
    count,
    width: geometry.pageWidth,
    height: geometry.pageHeight,
    spread: geometry.spread,
    startPage,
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
      head.textContent = index % 2 && geometry.spread ? book.title : paginator.headAt(index, chapterTitles);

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
  columns.style.transform = `translateX(${-page * (geometry.contentWidth + geometry.gap)}px)`;
  columns.innerHTML = book.chapters[unit]!.html;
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
