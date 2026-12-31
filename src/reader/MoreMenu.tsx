import { useCallback, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { Icon } from "../ui/Icon.tsx";
import { useDismiss } from "../ui/useDismiss.ts";
import { keyboardFocus } from "./useDrawerFocus.ts";

export function MoreMenu({ children }: { children: ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(root, open, close);

  const onItem = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest(".pt-share")) return;
    if (event.target instanceof Element && event.target.closest("button")) {
      if (event.currentTarget.contains(keyboardFocus())) trigger.current?.focus({ preventScroll: true });
      close();
    }
  };

  return (
    <div className="pt-more" ref={root}>
      <button
        ref={trigger}
        className={`pt-icon-button${open ? " active" : ""}`}
        onClick={() => setOpen(!open)}
        aria-label={t("reader.more")}
        aria-expanded={open}
        title={t("reader.more")}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div className="pt-more-menu" role="group" aria-label={t("reader.more")} onClick={onItem}>
          {children}
        </div>
      )}
    </div>
  );
}

export function ActionButton({
  labelled,
  active,
  pressed,
  label,
  title,
  icon,
  onClick,
}: {
  labelled: boolean;
  active: boolean;
  pressed?: boolean;
  label: string;
  title: string;
  icon: ReactNode;
  onClick(): void;
}) {
  return (
    <button
      className={`${labelled ? "pt-menu-item" : "pt-icon-button"}${active ? " active" : ""}`}
      onClick={onClick}
      aria-label={labelled ? undefined : label}
      aria-pressed={pressed}
      title={title}
    >
      {icon}
      {labelled && <span>{label}</span>}
    </button>
  );
}
