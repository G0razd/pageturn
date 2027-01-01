import { mathLine } from "../export/mathLine.ts";
import { textBlocks } from "../export/text.ts";
import { plainCopyText } from "./copyText.ts";

function formulaRangeText(range: Range): string | null {
  const ancestor = range.commonAncestorContainer;
  if (!(ancestor instanceof Element)) return null;
  const insideFormula = ancestor.closest("math") !== null;
  if (!insideFormula && !ancestor.querySelector("math")) return null;
  const selected = range.cloneContents();
  if (insideFormula) {
    const shell = ancestor.cloneNode(false) as Element;
    shell.append(selected);
    return mathLine(shell);
  }
  return selected.querySelector("math") ? textBlocks(selected).join("\n\n") : null;
}

export function selectionText(selection: Selection): string {
  const range = selection.rangeCount === 1 ? selection.getRangeAt(0) : null;
  return (range && formulaRangeText(range)) ?? selection.toString();
}

export function copyAsPlainText(event: ClipboardEvent | React.ClipboardEvent) {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
  const selection = window.getSelection();
  const text = selection ? plainCopyText(selectionText(selection)) : "";
  if (!text || !event.clipboardData) return;
  event.preventDefault();
  event.clipboardData.setData("text/plain", text);
}
