import { parseBody } from "./dom.ts";
import type { ExportBook } from "./model.ts";

export interface LinkPlace {
  chapter: number;
  anchor?: string;
}

export type FindPlace = (chapter: number | null, anchor?: string) => LinkPlace | null;

export function placeFinder(chapters: ExportBook["chapters"]): FindPlace {
  const owners = new Map<string, number>();
  chapters.forEach(({ html }, chapter) => {
    for (const { id } of Array.from(parseBody(html).querySelectorAll("[id]")))
      if (!owners.has(id)) owners.set(id, chapter);
  });
  return (chapter, anchor) => {
    const owner = anchor === undefined ? undefined : owners.get(anchor);
    if (owner !== undefined) return { chapter: owner, anchor };
    return chapter !== null && chapter in chapters ? { chapter } : null;
  };
}

export function rewriteLinks(html: string, find: FindPlace, hrefOf: (place: LinkPlace) => string): string {
  const body = parseBody(html);
  for (const link of Array.from(body.querySelectorAll('a[href^="#"]'))) {
    const unit = link.getAttribute("data-unit");
    const anchor = link.getAttribute("data-anchor") ?? link.getAttribute("href")!.slice(1);
    const place = find(unit === null ? null : Number(unit), anchor);
    if (place) link.setAttribute("href", hrefOf(place));
    else link.removeAttribute("href");
  }
  return body.innerHTML;
}
