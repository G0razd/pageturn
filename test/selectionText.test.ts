// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { copyAsPlainText, selectionText } from "../src/reader/selectionText.ts";

const FORMULA = "<math><mi>v</mi><mo>=</mo><mfrac><mi>s</mi><mi>t</mi></mfrac></math>";

function select(html: string, from = "#from", to = "#to") {
  document.body.innerHTML = html;
  const range = document.createRange();
  range.setStart(document.querySelector(from)!.firstChild!, 0);
  const end = document.querySelector(to)!;
  range.setEnd(end, end.childNodes.length);
  const selection = getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  return selection;
}

it("writes the formulas of a selection as a line of text", () => {
  const html = `<p id="from">Speed ${FORMULA} is</p><p id="to">steady.</p>`;
  expect(selectionText(select(html))).toBe("Speed v=(s)/(t) is\n\nsteady.");
});

it("keeps the shape when the selection starts and ends inside one formula", () => {
  const html = '<math><msup><mi id="from">b</mi><mn id="to">2</mn></msup></math>';
  expect(selectionText(select(html))).toBe("b^2");
});

it("writes only the selected part of a formula", () => {
  const html = '<p><b id="from">v</b> <math><mfrac><mi id="to">s</mi><mi>t</mi></mfrac></math></p>';
  expect(selectionText(select(html))).toBe("v s");
});

it("leaves a selection without a formula to the browser", () => {
  const html = `<p id="from">One </p><p id="to">two</p>${FORMULA}`;
  const selection = select(html);
  vi.spyOn(selection, "toString").mockReturnValue("the browser's text");
  expect(selectionText(selection)).toBe("the browser's text");
});

it("puts the formula on the clipboard as plain text", () => {
  select(`<p id="from">Speed <span id="to">${FORMULA}</span></p>`);
  const setData = vi.fn();
  const event = { target: document.body, clipboardData: { setData }, preventDefault: vi.fn() };
  copyAsPlainText(event as unknown as ClipboardEvent);
  expect(setData.mock.calls).toEqual([["text/plain", "Speed v=(s)/(t)"]]);
  expect(event.preventDefault).toHaveBeenCalledOnce();
});
