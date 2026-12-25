export const BLOCK_TAGS = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "caption",
  "center",
  "dd",
  "details",
  "div",
  "dl",
  "dt",
  "figcaption",
  "figure",
  "footer",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hr",
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "summary",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "tr",
  "ul",
]);

const BLOCK_SELECTOR = [...BLOCK_TAGS].join(",");

export const SKIPPED_TAGS = new Set(["script", "style", "template", "head"]);

export function parseBody(html: string): HTMLElement {
  return new DOMParser().parseFromString(html, "text/html").body;
}

export const hasBlocks = (element: Element) => element.querySelector(BLOCK_SELECTOR) !== null;

export function rawText(node: Node): string {
  if (node instanceof Element && node.localName === "br") return "\n";
  if (!node.hasChildNodes()) return node.nodeType === Node.TEXT_NODE ? (node.textContent ?? "") : "";
  return Array.from(node.childNodes).map(rawText).join("");
}

export function isDataTable(node: Element): node is HTMLTableElement {
  return node instanceof HTMLTableElement && Array.from(node.rows).some((row) => row.cells.length > 1);
}

export function tableRows(table: HTMLTableElement, cellText: (cell: Element) => string): string[][] {
  return Array.from(table.rows, (row) => Array.from(row.cells, cellText)).filter((row) => row.some(Boolean));
}
