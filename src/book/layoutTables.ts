const LAYOUT_SHARE = 0.8;
const LAYOUT_MIN_CHARACTERS = 4_000;
const KEPT_ATTRIBUTES = new Set(["id", "class", "style", "lang", "dir", "title", "xml:lang"]);
const SIZE_PROPERTIES = /^(?:(?:min-|max-)?(?:width|height)|border-spacing|table-layout)$/i;
const SECTIONS = new Set(["THEAD", "TBODY", "TFOOT"]);

const UNWRAPPED_TABLE = "pt-unwrapped-table";
const UNWRAPPED_ROW = "pt-unwrapped-row";
const UNWRAPPED_CELL = "pt-unwrapped-cell";

function textLength(node: Node): number {
  return (node.textContent ?? "").replace(/\s+/g, "").length;
}

export function isLayoutTable(tableText: number, documentText: number): boolean {
  return tableText >= LAYOUT_MIN_CHARACTERS && tableText >= documentText * LAYOUT_SHARE;
}

function blockFrom(source: Element, className: string): HTMLDivElement {
  const block = document.createElement("div");
  for (const { name, value } of Array.from(source.attributes))
    if (KEPT_ATTRIBUTES.has(name.toLowerCase())) block.setAttribute(name, value);
  for (const property of Array.from(block.style))
    if (SIZE_PROPERTIES.test(property)) block.style.removeProperty(property);
  if (!block.getAttribute("style")) block.removeAttribute("style");
  block.classList.add(className);
  return block;
}

function rowsOf(table: HTMLTableElement): HTMLTableRowElement[] {
  return Array.from(table.children).flatMap((child) =>
    child instanceof HTMLTableRowElement
      ? [child]
      : SECTIONS.has(child.tagName)
        ? Array.from(child.children).filter((row) => row instanceof HTMLTableRowElement)
        : [],
  );
}

function unwrap(table: HTMLTableElement): HTMLDivElement {
  const block = blockFrom(table, UNWRAPPED_TABLE);
  if (table.caption) block.append(...Array.from(table.caption.childNodes));
  for (const row of rowsOf(table)) {
    const rowBlock = blockFrom(row, UNWRAPPED_ROW);
    for (const cell of Array.from(row.cells)) {
      const cellBlock = blockFrom(cell, UNWRAPPED_CELL);
      cellBlock.append(...Array.from(cell.childNodes));
      rowBlock.append(cellBlock);
    }
    block.append(rowBlock);
  }
  return block;
}

function nextLayoutTable(root: DocumentFragment, documentText: number): HTMLTableElement | undefined {
  return Array.from(root.querySelectorAll("table")).find((table) =>
    isLayoutTable(textLength(table), documentText),
  );
}

export function unwrapLayoutTables(html: string): string {
  if (!/<table/i.test(html)) return html;
  const template = document.createElement("template");
  template.innerHTML = html;
  const documentText = textLength(template.content);
  let table = nextLayoutTable(template.content, documentText);
  if (!table) return html;
  while (table) {
    table.replaceWith(unwrap(table));
    table = nextLayoutTable(template.content, documentText);
  }
  return template.innerHTML;
}
