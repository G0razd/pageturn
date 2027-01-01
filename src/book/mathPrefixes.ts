const MATHML = "http://www.w3.org/1998/Math/MathML";
const DECLARATION = /\sxmlns:([\w.-]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/g;
const PREFIXED_MATH = /<([\w.-]+):math(?=[\s/>])/g;
const PREFIXED_TAG = /<(\/?)([\w.-]+):([\w.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)/g;
const DEFAULT_NAMESPACE = /\sxmlns\s*=\s*(?:"[^"]*"|'[^']*')/;

const namesMathml = (double?: string, single?: string) => (double ?? single ?? "").trim() === MATHML;

function mathPrefixes(markup: string): Set<string> {
  const declared = Array.from(markup.matchAll(DECLARATION)).filter(([, , double, single]) =>
    namesMathml(double, single),
  );
  return new Set([...declared, ...markup.matchAll(PREFIXED_MATH)].map(([, prefix]) => prefix!));
}

export function plainMathTags(markup: string): string {
  const prefixes = mathPrefixes(markup);
  if (!prefixes.size) return markup;
  return markup
    .replace(PREFIXED_TAG, (tag, slash: string, prefix: string, name: string, attributes: string) => {
      if (!prefixes.has(prefix)) return tag;
      if (slash || name !== "math") return `<${slash}${name}${attributes}`;
      return `<math xmlns="${MATHML}"${attributes.replace(DEFAULT_NAMESPACE, "")}`;
    })
    .replace(DECLARATION, (declaration, _prefix, double?: string, single?: string) =>
      namesMathml(double, single) ? "" : declaration,
    );
}
