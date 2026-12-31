export function showOwnSource(picture: Element) {
  picture.removeAttribute("srcset");
  for (const source of Array.from(picture.closest("picture")?.querySelectorAll("source") ?? []))
    source.remove();
}
