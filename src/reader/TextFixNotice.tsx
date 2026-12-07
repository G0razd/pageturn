import { useEffect, useState } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { Icon } from "../ui/Icon.tsx";

const VISIBLE_MS = 8000;

export function TextFixNotice({ enabled, onChange }: { enabled: boolean; onChange(enabled: boolean): void }) {
  const t = useT();
  const [shown, setShown] = useState(true);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!shown || held) return;
    const timer = window.setTimeout(() => setShown(false), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [shown, held]);

  if (!shown) return null;
  return (
    <div
      className="pt-text-fix-notice"
      role="status"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span>{enabled ? t("textFix.fixed") : t("textFix.broken")}</span>
      <button className="pt-button secondary" onClick={() => onChange(!enabled)}>
        {enabled ? t("textFix.keep") : t("textFix.fix")}
      </button>
      <button className="pt-icon-button" onClick={() => setShown(false)} aria-label={t("lookup.close")}>
        <Icon name="close" />
      </button>
    </div>
  );
}
