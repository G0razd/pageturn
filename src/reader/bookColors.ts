import type { Chapter, ReflowBook } from "../book/types.ts";
import { blend, isReadable, parseColor, type Rgba } from "./contrast.ts";

export type BookColors = "auto" | "publisher" | "theme";

const OWN_COLORS = /\sstyle="[^"]*(?:color|background)|\s(?:bgcolor|color|background)="/i;

export const hasOwnColors = (html: string) => OWN_COLORS.test(html);

const COLORED = '[style*="color" i], [style*="background" i], [bgcolor], [color], [background], a, mark';

export interface TextStyle {
  ink: string;
  background: string;
  image: string;
  hidden: boolean;
}

function computedStyleOf(element: Element): TextStyle {
  const style = getComputedStyle(element);
  return {
    ink: style.webkitTextFillColor || style.color,
    background: style.backgroundColor,
    image: style.backgroundImage,
    hidden: style.display === "none",
  };
}

function backdropOf({ background, image }: TextStyle, under: Rgba | null): Rgba | null {
  const own = parseColor(background);
  if (!own || (image && image !== "none")) return null;
  if (own[3] === 1) return own;
  return under && blend(own, under);
}

const hasText = (element: Element) =>
  Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.nodeValue?.trim());

export function hasUnreadableText(
  element: Element,
  page: { ink: Rgba | null; backdrop: Rgba | null },
  styleOf: (element: Element, context: string) => TextStyle,
): boolean {
  let { ink, backdrop } = page;
  if (element.matches(COLORED)) {
    const style = styleOf(element, `${ink}/${backdrop}`);
    if (style.hidden) return false;
    ink = parseColor(style.ink);
    backdrop = backdropOf(style, backdrop);
  }
  if (hasText(element) && (!ink || !backdrop || !isReadable(ink, backdrop))) return true;
  return Array.from(element.children).some((child) => hasUnreadableText(child, { ink, backdrop }, styleOf));
}

const STYLE_ATTRIBUTES = ["style", "class", "bgcolor", "color", "background"];

function cachedStyles(): (element: Element, context: string) => TextStyle {
  const styles = new Map<string, TextStyle>();
  return (element, context) => {
    const own = STYLE_ATTRIBUTES.map((name) => element.getAttribute(name));
    const key = JSON.stringify([context, element.tagName, own]);
    const known = styles.get(key) ?? computedStyleOf(element);
    styles.set(key, known);
    return known;
  };
}

export function unreadableUnits(chapters: Chapter[], reader: HTMLElement): number[] {
  const units = chapters.flatMap((chapter, unit) => (hasOwnColors(chapter.html) ? [unit] : []));
  if (!units.length) return [];
  const sheet = document.createElement("div");
  sheet.hidden = true;
  sheet.style.color = "var(--ink)";
  sheet.style.backgroundColor = "var(--paper)";
  const page = document.createElement("div");
  page.className = "book-content";
  sheet.append(page);
  reader.append(sheet);
  const style = computedStyleOf(sheet);
  const styleOf = cachedStyles();
  const colors = { ink: parseColor(style.ink), backdrop: parseColor(style.background) };
  const unreadable = units.filter((unit) => {
    const template = document.createElement("template");
    template.innerHTML = chapters[unit]!.html;
    for (const media of Array.from(template.content.querySelectorAll("img, svg, video, audio")))
      media.remove();
    page.replaceChildren(template.content);
    return Array.from(page.children).some((child) => hasUnreadableText(child, colors, styleOf));
  });
  sheet.remove();
  return unreadable;
}

export const unitScope = (units: number[]) =>
  `:is(.pt-columns, .pt-scroll-chapter):is(${units.map((unit) => `[data-unit="${unit}"]`).join(", ")})`;

export const themeColorsCss = (scope: string) =>
  [
    `${scope} :not(a, svg, svg *) { color: inherit !important; }`,
    `${scope} a { color: var(--pt-link) !important; }`,
    `${scope} :not(svg, svg *) { -webkit-text-fill-color: currentcolor !important; text-shadow: none !important; }`,
    `${scope} :not(img, hr, video, svg, svg *) { background: none !important; }`,
  ].join("\n");

const PUBLISHER_PAGE = `:is(.pt-book-area, .pt-scroll) {
  --paper: #fff;
  --ink: #000;
  --ink-soft: color-mix(in srgb, var(--ink) 60%, var(--paper));
  --pt-link: #c8642d;
  color-scheme: light;
}`;

export function publisherColorsCss({ colorCss = "", chapters }: Pick<ReflowBook, "colorCss" | "chapters">) {
  const colored = colorCss !== "" || chapters.some((chapter) => hasOwnColors(chapter.html));
  return colored ? `${PUBLISHER_PAGE}\n${colorCss}` : "";
}
