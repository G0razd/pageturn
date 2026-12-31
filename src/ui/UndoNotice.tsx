import { useT } from "../i18n/I18nProvider.tsx";
import "./undoNotice.css";

export function UndoNotice<T extends { id: string }>({
  className,
  items,
  text,
  onUndo,
  onHold,
}: {
  className: string;
  items: T[];
  text(item: T): string;
  onUndo(item: T): void;
  onHold(id: string, held: boolean): void;
}) {
  const t = useT();
  return (
    <div className={`pt-undo ${className}`} role="status">
      {items.map((item) => (
        <div
          className="pt-undo-item"
          key={item.id}
          onPointerEnter={() => onHold(item.id, true)}
          onPointerLeave={() => onHold(item.id, false)}
          onFocus={() => onHold(item.id, true)}
          onBlur={() => onHold(item.id, false)}
        >
          <span>{text(item)}</span>
          <button className="pt-button secondary" onClick={() => onUndo(item)}>
            {t("presets.undo")}
          </button>
        </div>
      ))}
    </div>
  );
}
