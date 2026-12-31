import { showOwnSource } from "./pictureSources.ts";

const XHTML_NAMESPACE = "http://www.w3.org/1999/xhtml";
const KEPT_ATTRIBUTES = ["id", "class", "style", "width", "height", "title"];

async function isPictureFile(url: string): Promise<boolean> {
  if (!url.startsWith("blob:")) return false;
  try {
    const response = await fetch(url);
    await response.body?.cancel();
    return !!response.headers.get("content-type")?.startsWith("image/");
  } catch {
    return false;
  }
}

function pictureOf(object: Element): Element {
  const picture = object.ownerDocument.createElementNS(XHTML_NAMESPACE, "img");
  for (const name of KEPT_ATTRIBUTES)
    if (object.hasAttribute(name)) picture.setAttribute(name, object.getAttribute(name)!);
  const description =
    object.getAttribute("aria-label") ??
    (object.textContent?.trim() || object.querySelector("img[alt]")?.getAttribute("alt"));
  picture.setAttribute("alt", (description ?? "").replace(/\s+/g, " ").trim());
  picture.setAttribute("src", object.getAttribute("data")!);
  return picture;
}

export async function showEpubPictures(doc: Document) {
  for (const picture of Array.from(doc.querySelectorAll("img[src]"))) showOwnSource(picture);
  for (const object of Array.from(doc.querySelectorAll("object[data]")))
    if (doc.contains(object) && (await isPictureFile(object.getAttribute("data")!)))
      object.replaceWith(pictureOf(object));
}
