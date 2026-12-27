import { strFromU8, strToU8, unzip, zip, type Unzipped } from "fflate";
import { wordFormula } from "./formulas.ts";

const TEXT_PART = /^word\/[^/]+\.xml$/;
const OLD_EQUATION = /\bProgID\s*=\s*["']Equation\./i;
const MARK = String.fromCharCode(0xe000);
const MARKED = new RegExp(`${MARK}(\\d+)${MARK}`, "g");

interface DocxFormulas {
  data: Uint8Array;
  missing: boolean;
  restore: (html: string) => string;
}

const unzipAll = (data: Uint8Array, wanted: (name: string) => boolean) =>
  new Promise<Unzipped>((resolve, reject) =>
    unzip(data, { filter: ({ name }) => wanted(name) }, (error, entries) =>
      error ? reject(error) : resolve(entries),
    ),
  );

const zipAll = (entries: Unzipped) =>
  new Promise<Uint8Array>((resolve, reject) =>
    zip(entries, { level: 0 }, (error, data) => (error ? reject(error) : resolve(data))),
  );

function markFormulas(xml: string, formulas: string[]): string {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const namespace = doc.documentElement.namespaceURI;
  const markOf = (formula: Element, block: boolean) => {
    const run = doc.createElementNS(namespace, "w:r");
    const text = doc.createElementNS(namespace, "w:t");
    text.textContent = `${MARK}${formulas.push(wordFormula(formula, block)) - 1}${MARK}`;
    run.append(text);
    return run;
  };
  const all = (parent: Document | Element, name: string) =>
    Array.from(parent.getElementsByTagNameNS("*", name));
  for (const paragraph of all(doc, "oMathPara"))
    paragraph.replaceWith(...all(paragraph, "oMath").map((formula) => markOf(formula, true)));
  for (const formula of all(doc, "oMath")) formula.replaceWith(markOf(formula, false));
  return new XMLSerializer().serializeToString(doc);
}

export async function readDocxFormulas(data: Uint8Array): Promise<DocxFormulas> {
  const parts = Object.entries(await unzipAll(data, (name) => TEXT_PART.test(name))).map(
    ([name, bytes]): [string, string] => [name, strFromU8(bytes)],
  );
  const missing = parts.some(([, xml]) => OLD_EQUATION.test(xml));
  const withFormulas = parts.filter(([, xml]) => xml.includes("oMath>"));
  if (!withFormulas.length) return { data, missing, restore: (html) => html };

  const formulas: string[] = [];
  const entries = await unzipAll(data, (name) => !name.endsWith("/"));
  for (const [name, xml] of withFormulas) entries[name] = strToU8(markFormulas(xml, formulas));
  return {
    data: await zipAll(entries),
    missing,
    restore: (html) => html.replace(MARKED, (_, index: string) => formulas[Number(index)] ?? ""),
  };
}
