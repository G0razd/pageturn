import { useEffect, useState, type ReactNode } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { Icon } from "../ui/Icon.tsx";

const VISIBLE_MS = 8000;

export function ReaderNotice({
  children,
  stays = false,
  urgent = false,
  onClose,
}: {
  children: ReactNode;
  stays?: boolean;
  urgent?: boolean;
  onClose?(): void;
}) {
  const t = useT();
  const [shown, setShown] = useState(true);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!shown || held || stays) return;
    const timer = window.setTimeout(() => setShown(false), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [shown, held, stays]);

  if (!shown) return null;
  return (
    <div
      className="pt-text-fix-notice"
      role={urgent ? "alert" : "status"}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {children}
      <button
        className="pt-icon-button"
        onClick={() => {
          setShown(false);
          onClose?.();
        }}
        aria-label={t("lookup.close")}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}
