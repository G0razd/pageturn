import { t } from "../i18n/translate.ts";
import { BookError } from "./bookError.ts";
import { escapeHtml, naturalCompare } from "./text.ts";
import type { ArchiveEntries, ReflowBook } from "./types.ts";
import { unzipEntries } from "./zip.ts";
const IMAGE_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  avif: "image/avif",
  svg: "image/svg+xml",
};

const FULL_IMAGE_CSS =
  ".book-content .pt-full-image { display: block; max-width: 100%; max-height: 100vh; max-height: 100cqh; margin: 0 auto; }";

export const imageTypeOf = (name: string) =>
  IMAGE_TYPES[/\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? ""];

export const isComicPage = (name: string) =>
  !!imageTypeOf(name) && !name.split("/").some((part) => part.startsWith(".") || part === "__MACOSX");

export const openCbz = async (file: Blob, name: string) => openComic(await unzipEntries(file), name);

export async function openComic(entries: ArchiveEntries, name: string): Promise<ReflowBook> {
  const pages = Array.from(entries.keys()).filter(isComicPage).sort(naturalCompare);
  if (!pages.length) throw new BookError(t("error.noImages"));

  const urls = pages.map((page) =>
    URL.createObjectURL(new Blob([entries.get(page)!], { type: imageTypeOf(page) })),
  );
  const labels = pages.map((page) => page.replace(/^.*\//, "").replace(/\.[^.]+$/, ""));
  const chapters = urls.map((url, index) => ({
    html: `<img class="pt-full-image" src="${url}" alt="${escapeHtml(labels[index]!)}">`,
    text: "",
    title: labels[index]!,
  }));

  return {
    kind: "reflow",
    format: "cbz",
    title: name.replace(/\.[^.]+$/, "") || "Comic",
    author: "",
    coverUrl: urls[0],
    css: FULL_IMAGE_CSS,
    chapters,
    toc: chapters.map((chapter, unit) => ({ label: chapter.title, target: { unit }, children: [] })),
    destroy() {
      for (const url of urls) URL.revokeObjectURL(url);
    },
  };
}
