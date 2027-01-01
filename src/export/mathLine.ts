interface Piece {
  text: string;
  spaceBefore?: boolean;
  spaceAfter?: boolean;
}

const HIDDEN = new Set(["annotation", "annotation-xml", "mphantom"]);
const TOKENS = new Set(["mi", "mn", "mo", "mtext", "ms"]);
const NAMED = "mi, mn, mtext, ms";
const INVISIBLE_OPERATORS = /[\u2061-\u2064]/g;
const SOURCE_EDGES = /^[ \t\r\n]+|[ \t\r\n]+$/g;
const WORD = /^\p{L}\p{M}*(?:\p{L}\p{M}*)+$/u;
const ATOM = /^(?:[\p{L}\p{M}]+|[\p{N}.,]+|.)$/u;
const PRIMES = /^['’′″‴⁗]+$/;
const ENDS_OPERAND = /[\p{L}\p{M}\p{N})\]}]$/u;
const STARTS_OPERAND = /^[\p{L}\p{N}]/u;

function isFenced(text: string): boolean {
  if (!text.startsWith("(") || !text.endsWith(")")) return false;
  let depth = 0;
  return Array.from(text).every((char, index, chars) => {
    if (char === "(") depth++;
    if (char === ")") depth--;
    return depth > 0 || index === chars.length - 1;
  });
}

const fence = (text: string) => (isFenced(text) ? text : `(${text})`);

const group = (text: string) => (ATOM.test(text) ? text : fence(text));

function needsSpace(left: Piece, right: Piece): boolean {
  if (left.spaceAfter && (right.spaceBefore || STARTS_OPERAND.test(right.text))) return true;
  return !!right.spaceBefore && ENDS_OPERAND.test(left.text);
}

function joinPieces(all: Piece[]): Piece {
  const pieces = all.filter(({ text }) => text);
  return {
    text: pieces
      .map((piece, index) => (index && needsSpace(pieces[index - 1]!, piece) ? ` ${piece.text}` : piece.text))
      .join(""),
    spaceBefore: pieces[0]?.spaceBefore,
    spaceAfter: pieces.at(-1)?.spaceAfter,
  };
}

function tokenPiece(source: string): Piece {
  const text = source.replace(INVISIBLE_OPERATORS, "").replace(SOURCE_EDGES, "").replace(/\s+/g, " ");
  const isWord = WORD.test(text);
  return { text, spaceBefore: isWord, spaceAfter: isWord };
}

const hasStrayText = (element: Element) => element.localName === "math" && element.childElementCount > 0;

const row = (element: Element): Piece =>
  joinPieces(Array.from(hasStrayText(element) ? element.children : element.childNodes, nodePiece));

const lineOf = (element: Element) => nodePiece(element).text.trim();

function fraction(element: Element, top: string, bottom: string): Piece {
  if (!top || !bottom) return { text: top || bottom };
  if (parseFloat(element.getAttribute("linethickness") ?? "") === 0) return { text: `(${top}; ${bottom})` };
  return { text: `${fence(top)}/${fence(bottom)}`, spaceBefore: true, spaceAfter: true };
}

function scripts(base: string, sub: string, sup: string): Piece {
  const prime = PRIMES.test(sup);
  const below = sub && `_${group(sub)}`;
  const above = sup && (prime ? sup : `^${group(sup)}`);
  return { text: `${base && group(base)}${below}${above}`, spaceAfter: !!below || (!!above && !prime) };
}

const isSign = (element: Element) => !element.matches(NAMED) && !element.querySelector(NAMED);

function fenced(element: Element): Piece {
  const separator = Array.from((element.getAttribute("separators") ?? ",").replace(/\s/g, ""));
  const inner = Array.from(element.children, lineOf)
    .map((part, index) => (index ? `${separator[index - 1] ?? separator.at(-1) ?? ""}${part}` : part))
    .join("");
  return { text: `${element.getAttribute("open") ?? "("}${inner}${element.getAttribute("close") ?? ")"}` };
}

function laidOut(element: Element): Piece | null {
  const parts = Array.from(element.children);
  const [first = "", second = "", third = ""] = parts.map(lineOf);
  switch (`${element.localName} ${parts.length}`) {
    case "mfrac 2":
      return fraction(element, first, second);
    case "msup 2":
      return scripts(first, "", second);
    case "msub 2":
      return scripts(first, second, "");
    case "msubsup 3":
    case "munderover 3":
      return scripts(first, second, third);
    case "munder 2":
      return isSign(parts[1]!) ? null : scripts(first, second, "");
    case "mover 2":
      return isSign(parts[1]!) ? null : scripts(first, "", second);
    case "mroot 2":
      return { text: `root${fence(second)}${fence(first)}`, spaceBefore: true, spaceAfter: true };
    default:
      return null;
  }
}

function nodePiece(node: Node): Piece {
  if (node.nodeType === Node.TEXT_NODE) return tokenPiece(node.textContent ?? "");
  if (!(node instanceof Element) || HIDDEN.has(node.localName)) return { text: "" };
  if (TOKENS.has(node.localName)) return tokenPiece(node.textContent ?? "");
  switch (node.localName) {
    case "mspace":
      return { text: " " };
    case "msqrt": {
      const { text } = row(node);
      return { text: text && `sqrt${fence(text.trim())}`, spaceBefore: true, spaceAfter: true };
    }
    case "mfenced":
      return fenced(node);
    case "mtable":
      return { text: Array.from(node.children, lineOf).join("; ") };
    case "mtr":
    case "mlabeledtr":
      return { text: Array.from(node.children, lineOf).join(" ") };
    default:
      return laidOut(node) ?? row(node);
  }
}

export const mathLine = (element: Element) => lineOf(element).replace(/ {2,}/g, " ");

export function formulaText(math: Element): string {
  const line = mathLine(math);
  return math.getAttribute("display") === "block" ? `\n${line}\n` : line;
}
