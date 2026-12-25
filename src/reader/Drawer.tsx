import { useEffect, type ReactNode } from "react";
import { Icon } from "../ui/Icon.tsx";

export function Drawer({
  open,
  side,
  title,
  closeLabel,
  hearsKey,
  onClose,
  children,
}: {
  open: boolean;
  side: "left" | "right";
  title: string;
  closeLabel: string;
  hearsKey(target: EventTarget | null): boolean;
  onClose(): void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && hearsKey(event.target)) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, hearsKey]);

  return (
    <>
      <div className={`pt-scrim${open ? " open" : ""}`} onClick={onClose} aria-hidden="true" />
      <aside
        className={`pt-drawer pt-drawer-${side}${open ? " open" : ""}`}
        aria-hidden={!open}
        aria-label={title}
      >
        <div className="pt-drawer-head">
          <h2>{title}</h2>
          <button className="pt-icon-button" onClick={onClose} aria-label={closeLabel}>
            <Icon name="close" />
          </button>
        </div>
        <div className="pt-drawer-body">{open && children}</div>
      </aside>
    </>
  );
}
