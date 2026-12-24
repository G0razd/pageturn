import type { Chapter } from "./types.ts";

const PICTURES = "img, image, video, canvas, math, path";
const UNSEEN = "title, desc, style, script";

export interface PageContent {
  hasText: boolean;
  pictures: (string | null)[];
}

export function pageContent(html: string): PageContent {
  const root = document.createElement("div");
  root.innerHTML = html;
  for (const element of Array.from(root.querySelectorAll(UNSEEN))) element.remove();
  return {
    hasText: !!root.textContent?.trim(),
    pictures: Array.from(root.querySelectorAll(PICTURES)).map(
      (picture) =>
        picture.getAttribute("src") ?? picture.getAttribute("href") ?? picture.getAttribute("xlink:href"),
    ),
  };
}

const isEmpty = ({ hasText, pictures }: PageContent) => !hasText && pictures.length === 0;

export function coverCandidate(pages: Iterable<PageContent>): { unit: number; src: string } | null {
  let candidate: { unit: number; src: string } | null = null;
  let unit = 0;
  for (const page of pages) {
    if (!isEmpty(page)) {
      if (candidate) return candidate;
      const src = page.pictures[0];
      if (page.hasText || page.pictures.length !== 1 || !src) return null;
      candidate = { unit, src };
    }
    unit++;
  }
  return null;
}

export function sameBytes(first: Uint8Array, second: Uint8Array): boolean {
  return first.length === second.length && first.every((byte, index) => byte === second[index]);
}

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());

function* contents(chapters: readonly Chapter[]) {
  for (const chapter of chapters) yield pageContent(chapter.html);
}

export async function markCoverPage(chapters: Chapter[], cover: Blob | undefined): Promise<Chapter[]> {
  const candidate = cover && coverCandidate(contents(chapters));
  if (!candidate?.src.startsWith("blob:")) return chapters;
  try {
    const picture = await (await fetch(candidate.src)).blob();
    if (!sameBytes(await bytesOf(picture), await bytesOf(cover!))) return chapters;
  } catch {
    return chapters;
  }
  return chapters.map((chapter, unit) =>
    unit === candidate.unit ? { ...chapter, repeatsCover: true } : chapter,
  );
}
