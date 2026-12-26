import { rootElement, type RootElement } from "./rootSelectors.ts";

export interface BookSheet {
  css: string;
  units: number[];
}

export interface RootReach {
  whole: boolean;
  units: number[];
}

const CLASS_ONLY = /^(?:html\s*>?\s*)?(?:\.[^\s.,#:*[>+~]+)+$/i;
const ROOT_TAG = /(^|[\s>])(html|body)(?![\w-])/gi;
const OWN_CLASS = /\.pt-own-(\d+)/g;

export const ownClass = (unit: number) => `pt-own-${unit}`;

export const ownUnits = (css: string): Set<number> =>
  new Set(Array.from(css.matchAll(OWN_CLASS), ([, unit]) => Number(unit)));

function matches(element: Element, selector: string): boolean {
  try {
    return element.matches(selector);
  } catch {
    return true;
  }
}

export function rootMatch(selector: string, doc: Document): RootElement | null {
  const written = selector.trim();
  const root = rootElement(written);
  if (!root && !CLASS_ONLY.test(written)) return null;
  const query = written.replace(ROOT_TAG, (tag) => tag.toLowerCase());
  if (root !== "html" && matches(doc.body, query)) return "body";
  return root !== "body" && matches(doc.documentElement, query) ? "html" : null;
}

export class RootStyles {
  private readonly docs: Document[];
  private readonly known = new Map<string, (RootElement | null)[]>();

  constructor(docs: Document[]) {
    this.docs = docs;
  }

  matchesOf(selector: string): (RootElement | null)[] {
    const matched = this.known.get(selector) ?? this.docs.map((doc) => rootMatch(selector, doc));
    this.known.set(selector, matched);
    return matched;
  }

  reach(selectors: string[], sheetUnits: number[]): RootReach {
    const units = sheetUnits.filter((unit) => selectors.some((selector) => this.matchesOf(selector)[unit]));
    return units.length * 2 > this.docs.length ? { whole: true, units: [] } : { whole: false, units };
  }
}
