const ROOT_SELECTOR = /^(?:html|body|:root)(?=$|[\s.#[:>+~])/i;
const ROOT_TOKEN = /^(?:html|body|:root)(?:[.#[:][^\s>+~]*)?/i;

export type RootElement = "html" | "body";

export function insideRoot(selector: string): string {
  let rest = selector;
  while (ROOT_SELECTOR.test(rest)) rest = rest.replace(ROOT_TOKEN, "").replace(/^\s*>?\s*/, "");
  return rest;
}

export function rootElement(selector: string): RootElement | null {
  if (insideRoot(selector.trim()) !== "") return null;
  const last =
    selector
      .trim()
      .split(/[\s>]+/)
      .at(-1) ?? "";
  return /^body/i.test(last) ? "body" : "html";
}
