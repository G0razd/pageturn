const DIRECTION = /^(?:ltr|rtl|auto)$/;

function runsRightToLeft({ body, documentElement }: Document): boolean {
  const written = [body, documentElement].map((root) => root.getAttribute("dir")?.trim().toLowerCase() ?? "");
  return written.find((direction) => DIRECTION.test(direction)) === "rtl";
}

export function inRootDirection(html: string, doc: Document): string {
  return runsRightToLeft(doc) ? `<div dir="rtl">${html}</div>` : html;
}
