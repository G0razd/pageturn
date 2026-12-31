import { useEffect } from "react";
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
  return (
    <div className={`pt-undo ${className}`} role="status">
      {items.map((item) => (
        <UndoItem key={item.id} id={item.id} text={text(item)} onUndo={() => onUndo(item)} onHold={onHold} />
      ))}
    </div>
  );
}

function UndoItem({
  id,
  text,
  onUndo,
  onHold,
}: {
  id: string;
  text: string;
  onUndo(): void;
  onHold(id: string, held: boolean): void;
}) {
  const t = useT();
  useEffect(() => () => onHold(id, false), [id, onHold]);
  return (
    <div
      className="pt-undo-item"
      onPointerEnter={() => onHold(id, true)}
      onPointerLeave={() => onHold(id, false)}
      onFocus={() => onHold(id, true)}
      onBlur={() => onHold(id, false)}
    >
      <span>{text}</span>
      <button className="pt-button secondary" onClick={onUndo}>
        {t("presets.undo")}
      </button>
    </div>
  );
}
