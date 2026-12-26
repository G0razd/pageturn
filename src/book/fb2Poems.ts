const VERSE_ID = "pageturn-verse-";

const childrenNamed = (parent: Element, name: string) =>
  Array.from(parent.children).filter((child) => child.nodeName === name);

function renamed(element: Element, name: string): Element {
  const copy = element.ownerDocument.createElementNS(element.namespaceURI, name);
  for (const { namespaceURI, name: attribute, value } of Array.from(element.attributes))
    copy.setAttributeNS(namespaceURI, attribute, value);
  copy.append(...Array.from(element.childNodes));
  return copy;
}

function showPoemTitle(title: Element) {
  const lines = childrenNamed(title, "p").map((line) => renamed(line, "subtitle"));
  if (title.id && lines[0] && !lines[0].id) lines[0].setAttribute("id", title.id);
  title.replaceWith(...lines);
}

function markVerses(stanza: Element, firstId: number): number {
  const verses = childrenNamed(stanza, "v");
  if (!verses.some((verse) => verse.children.length)) return 0;
  for (const [index, verse] of verses.entries()) {
    const line = renamed(verse, "subtitle");
    line.setAttribute("id", `${VERSE_ID}${firstId + index}`);
    verse.replaceWith(line);
  }
  return verses.length;
}

export function prepareFb2(doc: Document): { changed: boolean; verses: boolean } {
  const titles = Array.from(doc.querySelectorAll("poem > title"));
  const annotations = Array.from(doc.querySelectorAll("section > annotation"));
  titles.forEach(showPoemTitle);
  for (const annotation of annotations) annotation.replaceWith(renamed(annotation, "cite"));
  let verses = 0;
  for (const stanza of Array.from(doc.querySelectorAll("poem > stanza")))
    verses += markVerses(stanza, verses);
  return { changed: titles.length + annotations.length + verses > 0, verses: verses > 0 };
}

export function joinVerses(doc: Document) {
  for (const line of Array.from(doc.querySelectorAll(`.stanza > [id^="${VERSE_ID}"]`)))
    line.replaceWith(...Array.from(line.childNodes), doc.createElementNS(line.namespaceURI, "br"));
}
