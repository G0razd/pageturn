import { imageTypeOf } from "./comic.ts";
import type { ArchiveEntries } from "./types.ts";

export interface PageFolder {
  page: string;
  entries: ArchiveEntries;
}

const ARCHIVE_ROOT = "http://archive.invalid/";
const PICTURE_ATTRIBUTES: Record<string, string[]> = {
  img: ["src"],
  image: ["href", "xlink:href"],
};

const decoded = (path: string) => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

function pathInArchive(source: string, page: string): string | null {
  try {
    const base = new URL(page.split("/").map(encodeURIComponent).join("/"), ARCHIVE_ROOT);
    const url = new URL(source, base);
    return url.href.startsWith(ARCHIVE_ROOT) ? url.pathname.slice(1) : null;
  } catch {
    return null;
  }
}

function pictureFinder({ page, entries }: PageFolder) {
  const byLowerCase = new Map(Array.from(entries.keys(), (path) => [path.toLowerCase(), path]));
  return (source: string): string | null => {
    const path = source.trim() && pathInArchive(source, page);
    if (!path) return null;
    const found = [decoded(path), path]
      .map((name) => (entries.has(name) ? name : byLowerCase.get(name.toLowerCase())))
      .find((name) => name !== undefined);
    return found && imageTypeOf(found) ? found : null;
  };
}

function pictureLinks(body: HTMLElement, folder: PageFolder) {
  const find = pictureFinder(folder);
  return Array.from(body.querySelectorAll("img, image")).flatMap((element) =>
    PICTURE_ATTRIBUTES[element.localName]!.flatMap((attribute) => {
      const path = find(element.getAttribute(attribute) ?? "");
      return path ? [{ element, attribute, path }] : [];
    }),
  );
}

export const shownPictures = (body: HTMLElement, folder: PageFolder) =>
  new Set(pictureLinks(body, folder).map(({ path }) => path));

export function embedPictures(body: HTMLElement, folder: PageFolder): string[] {
  const urls = new Map<string, string>();
  for (const { element, attribute, path } of pictureLinks(body, folder)) {
    if (!urls.has(path))
      urls.set(path, URL.createObjectURL(new Blob([folder.entries.get(path)!], { type: imageTypeOf(path) })));
    element.setAttribute(attribute, urls.get(path)!);
    element.removeAttribute("srcset");
    for (const source of Array.from(element.closest("picture")?.querySelectorAll("source") ?? []))
      source.remove();
  }
  return Array.from(urls.values());
}
