const LAYOUT_SHARE = 0.8;
const LAYOUT_MIN_CHARACTERS = 4_000;
const KEPT_ATTRIBUTES = new Set(["id", "class", "style", "lang", "dir", "title", "xml:lang"]);
const DROPPED_PROPERTIES =
  /^(?:(?:min-|max-)?(?:width|height)|border-spacing|table-layout|display|float|position|flex|flex-.*|order)$/i;
const SECTIONS = new Set(["THEAD", "TBODY", "TFOOT"]);

export const UNWRAPPED_TABLE_CSS = `
.pt-unwrapped-table, .pt-unwrapped-group, .pt-unwrapped-caption { display: block !important; }
.pt-unwrapped-row { display: block !important; }
.pt-unwrapped-columns { display: flex !important; gap: 0.75em; }
.pt-unwrapped-cell { display: block !important; flex: 1 1 0; min-width: 0; }
.pt-unwrapped-cell:first-child:not(:only-child) { flex: 0 0 22%; }
`;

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
    if (DROPPED_PROPERTIES.test(property)) block.style.removeProperty(property);
  if (!block.getAttribute("style")) block.removeAttribute("style");
  block.classList.add(className);
  return block;
}

function movedInto(source: Element, className: string): HTMLDivElement {
  const block = blockFrom(source, className);
  block.append(...Array.from(source.childNodes));
  return block;
}

function unwrapRow(row: HTMLTableRowElement): HTMLDivElement {
  const block = blockFrom(row, "pt-unwrapped-row");
  if (row.cells.length > 1) block.classList.add("pt-unwrapped-columns");
  for (const cell of Array.from(row.cells)) block.append(movedInto(cell, "pt-unwrapped-cell"), " ");
  return block;
}

function unwrapChildren(parent: Element, into: HTMLElement): HTMLElement {
  for (const child of Array.from(parent.children)) {
    if (child instanceof HTMLTableRowElement) into.append(unwrapRow(child), "\n");
    else if (child.tagName === "CAPTION") into.append(movedInto(child, "pt-unwrapped-caption"), "\n");
    else if (SECTIONS.has(child.tagName))
      into.append(unwrapChildren(child, blockFrom(child, "pt-unwrapped-group")));
  }
  return into;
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
    table.replaceWith(unwrapChildren(table, blockFrom(table, "pt-unwrapped-table")));
    table = nextLayoutTable(template.content, documentText);
  }
  return template.innerHTML;
}
