import { t } from "../i18n/translate.ts";
import { BookError } from "./bookError.ts";
import { decodeText, sectionHtml, splitText } from "./text.ts";
import type { Chapter, ReflowBook } from "./types.ts";

const textOf = (html: string) => {
  const element = document.createElement("div");
  element.innerHTML = html;
  return element.textContent ?? "";
};

export function textBook(text: string, title: string, format: "txt" | "doc" = "txt"): ReflowBook {
  const sections = splitText(text);
  if (!sections.length) throw new BookError(t("error.emptyText"));
  const chapters: Chapter[] = sections.map((section, index) => {
    const html = sectionHtml(section);
    return {
      html,
      text: textOf(html),
      title: section.title ?? (sections.length > 1 ? `Part ${index + 1}` : title),
    };
  });
  return {
    kind: "reflow",
    format,
    title,
    author: "",
    css: "",
    chapters,
    toc: chapters.map((chapter, unit) => ({ label: chapter.title, target: { unit }, children: [] })),
    destroy() {},
  };
}

export async function openText(file: Blob, name: string): Promise<ReflowBook> {
  const text = decodeText(new Uint8Array(await file.arrayBuffer()));
  return textBook(text, name.replace(/\.[^.]+$/, "") || "Untitled");
}
