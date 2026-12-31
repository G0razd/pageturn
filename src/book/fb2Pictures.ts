const XLINK = "http://www.w3.org/1999/xlink";
const PICTURE_KEY = "pageturn-picture-";

interface Fb2Picture {
  source: string;
  alt: string;
  title: string;
}

function pictureSource(picture: Element, files: Map<string, Element>): string {
  const href = picture.getAttributeNS(XLINK, "href");
  if (!href) return "data:,";
  const file = files.get(href.split("#")[1] ?? "");
  return file ? `data:${file.getAttribute("content-type")};base64,${file.textContent}` : href;
}

export function takePictures(doc: Document): Fb2Picture[] {
  const files = new Map(Array.from(doc.querySelectorAll("binary"), (file) => [file.id, file]));
  return Array.from(doc.querySelectorAll("body image"), (picture, index) => {
    const taken = {
      source: pictureSource(picture, files),
      alt: picture.getAttribute("alt") ?? "",
      title: picture.getAttribute("title") ?? "",
    };
    picture.setAttributeNS(XLINK, "xlink:href", `${PICTURE_KEY}${index}`);
    return taken;
  });
}

export function putPictures(doc: Document, pictures: readonly Fb2Picture[]) {
  for (const shown of Array.from(doc.querySelectorAll(`img[src^="${PICTURE_KEY}"]`))) {
    const picture = pictures[Number(shown.getAttribute("src")!.slice(PICTURE_KEY.length))];
    if (!picture) continue;
    shown.setAttribute("src", picture.source);
    shown.setAttribute("alt", picture.alt);
    if (picture.title) shown.setAttribute("title", picture.title);
    else shown.removeAttribute("title");
  }
}
