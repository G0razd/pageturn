const MIN_TEXT_EM = 8;
const PICTURES = "img, svg, video";

export function crowdsText(picture: number, line: number, fontSize: number): boolean {
  const room = line - picture;
  return room > 0 && room < MIN_TEXT_EM * fontSize && picture > room / 2;
}

const sum = (style: CSSStyleDeclaration, names: string[]) =>
  names.reduce((total, name) => total + (parseFloat(style.getPropertyValue(name)) || 0), 0);

const edges = (style: CSSStyleDeclaration) =>
  sum(style, ["padding-left", "padding-right", "border-left-width", "border-right-width"]);

const isBorderBox = (style: CSSStyleDeclaration) => style.boxSizing === "border-box";

const outerWidth = (style: CSSStyleDeclaration) =>
  parseFloat(style.width) + (isBorderBox(style) ? 0 : edges(style));

const innerWidth = (style: CSSStyleDeclaration) =>
  parseFloat(style.width) - (isBorderBox(style) ? edges(style) : 0);

function lineBox(element: Element, root: Element): CSSStyleDeclaration {
  let box = element.parentElement!;
  while (box !== root && /^(?:inline|contents)$/.test(getComputedStyle(box).display))
    box = box.parentElement!;
  return getComputedStyle(box);
}

function aroundPictures(root: Element): Set<HTMLElement> {
  const found = new Set<HTMLElement>();
  for (const picture of Array.from(root.querySelectorAll<HTMLElement>(PICTURES)))
    for (let node = picture; node !== root && !found.has(node); node = node.parentElement!) found.add(node);
  return found;
}

function takeWholeLine(element: HTMLElement, width: number): () => void {
  const own = element.getAttribute("style");
  const margin = `calc(50% - ${Math.floor(width) / 2}px)`;
  const rules = {
    "box-sizing": "border-box",
    width: `${width}px`,
    "max-width": "100%",
    "margin-left": margin,
    "margin-right": margin,
  };
  for (const [name, value] of Object.entries(rules)) element.style.setProperty(name, value, "important");
  return () => {
    if (own === null) element.removeAttribute("style");
    else element.setAttribute("style", own);
  };
}

function crowdingWidth(element: HTMLElement, root: Element): number | null {
  const style = getComputedStyle(element);
  if (!style.float || style.float === "none") return null;
  const line = lineBox(element, root);
  if (/flex|grid/.test(line.display)) return null;
  const width = outerWidth(style);
  const taken = width + sum(style, ["margin-left", "margin-right"]);
  return crowdsText(taken, innerWidth(line), parseFloat(line.fontSize)) ? width : null;
}

export function setWidePicturesApart(root: Element): (() => void)[] {
  const crowding = Array.from(aroundPictures(root)).flatMap((element) => {
    const width = crowdingWidth(element, root);
    return width === null ? [] : [{ element, width }];
  });
  return crowding.map(({ element, width }) => takeWholeLine(element, width));
}
