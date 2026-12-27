const MATHML = "http://www.w3.org/1998/Math/MathML";
const SPACE = String.fromCharCode(0xa0);
const MACRON = String.fromCharCode(0xaf);
const CIRCUMFLEX = String.fromCharCode(0x302);

const ACCENTS: Record<number, string> = {
  0x300: "`",
  0x301: "´",
  0x302: "^",
  0x303: "~",
  0x304: MACRON,
  0x305: MACRON,
  0x306: "˘",
  0x307: "˙",
  0x308: "¨",
  0x30c: "ˇ",
  0x20d7: "→",
};
const INTEGRAL = /^[∫∬∭∮∯∰]$/;
const TOKENS = /\d+(?:[.,]\d+)*|\p{L}\p{M}*|\s+|./gsu;
const NAME_TOKENS = /\d+(?:[.,]\d+)*|(?:\p{L}\p{M}*)+|\s+|./gsu;
const ANNOTATIONS = new Set(["annotation", "annotation-xml"]);

function create(name: string, children: Node[] = [], attributes: Record<string, string> = {}): Element {
  const element = document.createElementNS(MATHML, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  element.append(...children);
  return element;
}

const token = (name: string, text: string, attributes?: Record<string, string>) =>
  create(name, [document.createTextNode(text)], attributes);

const childrenOf = (parent: Element, name: string) =>
  Array.from(parent.children).filter((child) => child.localName === name);

const attributeOf = (element: Element, name: string) =>
  Array.from(element.attributes).find((attribute) => attribute.localName === name)?.value;

function setting(element: Element, name: string): string | undefined {
  const properties = childrenOf(element, `${element.localName}Pr`)[0];
  const property = properties && childrenOf(properties, name)[0];
  return property && (attributeOf(property, "val") ?? "");
}

function wordRun(run: Element): Element[] {
  const text = childrenOf(run, "t")
    .map((part) => part.textContent ?? "")
    .join("");
  if (setting(run, "nor") !== undefined) return text ? [token("mtext", text.replace(/\s/g, SPACE))] : [];
  const upright = setting(run, "sty") === "p";
  return (text.match(upright ? NAME_TOKENS : TOKENS) ?? []).map((part) => {
    if (/^\d/.test(part)) return token("mn", part);
    if (/^\s/.test(part)) return token("mtext", SPACE);
    if (/^\p{L}/u.test(part)) return token("mi", part, upright ? { mathvariant: "normal" } : {});
    return token("mo", part);
  });
}

function wordNodes(parent: Element): Element[] {
  return Array.from(parent.children).flatMap((child) =>
    child.localName.endsWith("Pr") || child.localName === "del" ? [] : wordNode(child),
  );
}

function delimited(element: Element, part: (name: string) => Element[]): Element[] {
  const fence = (text: string) => (text ? [token("mo", text)] : []);
  const separator = setting(element, "sepChr") ?? "|";
  const inner = part("e").flatMap((entry, index) => (index ? [...fence(separator), entry] : [entry]));
  return [
    create("mrow", [
      ...fence(setting(element, "begChr") ?? "("),
      ...inner,
      ...fence(setting(element, "endChr") ?? ")"),
    ]),
  ];
}

function fraction(element: Element, top: Element, bottom: Element): Element {
  const type = setting(element, "type");
  if (type === "lin") return create("mrow", [top, token("mo", "/"), bottom]);
  return create("mfrac", [top, bottom], type === "noBar" ? { linethickness: "0" } : {});
}

function largeOperator(element: Element, sub: Element, sup: Element): Element {
  const sign = setting(element, "chr") || "∫";
  const limits = setting(element, "limLoc") ?? (INTEGRAL.test(sign) ? "subSup" : "undOvr");
  return create(limits === "subSup" ? "msubsup" : "munderover", [token("mo", sign), sub, sup]);
}

function equationArray(element: Element): Element {
  const table = create(
    "mtable",
    childrenOf(element, "e").map((line) => create("mtr", [create("mtd", wordNodes(line))])),
  );
  for (const mark of Array.from(table.querySelectorAll("mo"))) if (mark.textContent === "&") mark.remove();
  return table;
}

function wordNode(element: Element): Element[] {
  const part = (name: string) => childrenOf(element, name).map((child) => create("mrow", wordNodes(child)));
  const only = (name: string) => part(name)[0] ?? create("mrow");
  switch (element.localName) {
    case "r":
      return wordRun(element);
    case "f":
      return [fraction(element, only("num"), only("den"))];
    case "sSup":
      return [create("msup", [only("e"), only("sup")])];
    case "sSub":
      return [create("msub", [only("e"), only("sub")])];
    case "sSubSup":
      return [create("msubsup", [only("e"), only("sub"), only("sup")])];
    case "sPre":
      return [create("msubsup", [create("mrow"), only("sub"), only("sup")]), only("e")];
    case "rad": {
      const degree = only("deg");
      return [degree.childNodes.length ? create("mroot", [only("e"), degree]) : create("msqrt", [only("e")])];
    }
    case "nary":
      return [largeOperator(element, only("sub"), only("sup")), only("e")];
    case "d":
      return delimited(element, part);
    case "func":
      return [only("fName"), token("mtext", SPACE), only("e")];
    case "limLow":
      return [create("munder", [only("e"), only("lim")])];
    case "limUpp":
      return [create("mover", [only("e"), only("lim")])];
    case "acc": {
      const accent = setting(element, "chr") || CIRCUMFLEX;
      const sign = token("mo", ACCENTS[accent.charCodeAt(0)] ?? accent, { stretchy: "false" });
      return [create("mover", [only("e"), sign], { accent: "true" })];
    }
    case "bar":
      return [
        create(setting(element, "pos") === "top" ? "mover" : "munder", [only("e"), token("mo", MACRON)]),
      ];
    case "groupChr":
      return [
        create(setting(element, "pos") === "top" ? "mover" : "munder", [
          only("e"),
          token("mo", setting(element, "chr") || "⏟"),
        ]),
      ];
    case "m":
      return [
        create(
          "mtable",
          childrenOf(element, "mr").map((line) =>
            create(
              "mtr",
              childrenOf(line, "e").map((cell) => create("mtd", wordNodes(cell))),
            ),
          ),
        ),
      ];
    case "eqArr":
      return [equationArray(element)];
    default:
      return wordNodes(element);
  }
}

export function wordFormula(formula: Element, block: boolean): string {
  return create("math", wordNodes(formula), block ? { display: "block" } : {}).outerHTML;
}

function plainMath(element: Element): Node[] {
  if (ANNOTATIONS.has(element.localName)) return [];
  const children = Array.from(element.childNodes).flatMap((child): Node[] => {
    if (child.nodeType === Node.TEXT_NODE) return [document.createTextNode(child.nodeValue ?? "")];
    return child.nodeType === Node.ELEMENT_NODE ? plainMath(child as Element) : [];
  });
  if (element.localName === "semantics") return children;
  const attributes = Array.from(element.attributes)
    .filter(({ name }) => !name.startsWith("xmlns"))
    .map(({ localName, value }): [string, string] => [localName, value]);
  return [create(element.localName, children, Object.fromEntries(attributes))];
}

export function documentFormula(root: Element | null | undefined): Node | null {
  if (root?.localName !== "math") return null;
  const [math] = plainMath(root);
  return math?.textContent?.trim() ? math : null;
}
