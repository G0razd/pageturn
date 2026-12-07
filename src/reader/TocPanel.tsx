import type { Target, TocItem } from "../book/types.ts";

export function TocPanel({
  toc,
  currentUnit,
  onSelect,
}: {
  toc: TocItem[];
  currentUnit: number;
  onSelect(target: Target): void;
}) {
  if (toc.length === 0) return <p className="pt-muted pt-empty">This book has no table of contents.</p>;
  return (
    <nav className="pt-toc">
      <TocList items={toc} currentUnit={currentUnit} onSelect={onSelect} depth={0} />
    </nav>
  );
}

function TocList({
  items,
  currentUnit,
  onSelect,
  depth,
}: {
  items: TocItem[];
  currentUnit: number;
  onSelect(target: Target): void;
  depth: number;
}) {
  return (
    <ol className={depth ? "pt-toc-nested" : undefined}>
      {items.map((item, index) => (
        <li key={index}>
          <button
            className={`pt-toc-item${item.target?.unit === currentUnit ? " current" : ""}`}
            disabled={!item.target}
            onClick={() => item.target && onSelect(item.target)}
          >
            {item.label}
          </button>
          {item.children.length > 0 && (
            <TocList items={item.children} currentUnit={currentUnit} onSelect={onSelect} depth={depth + 1} />
          )}
        </li>
      ))}
    </ol>
  );
}
