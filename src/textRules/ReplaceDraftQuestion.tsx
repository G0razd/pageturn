import { useEffect, useRef } from "react";
import { useT } from "../i18n/I18nProvider.tsx";

export function ReplaceDraftQuestion({ onReplace, onKeep }: { onReplace(): void; onKeep(): void }) {
  const t = useT();
  const keep = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement;
    keep.current?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <div className="pt-rules-question" role="alertdialog" aria-labelledby="pt-rules-question">
      <p id="pt-rules-question">{t("rules.replaceQuestion")}</p>
      <div className="pt-rules-actions">
        <button className="pt-button" ref={keep} onClick={onKeep}>
          {t("rules.replaceKeep")}
        </button>
        <button className="pt-button secondary" onClick={onReplace}>
          {t("rules.replaceConfirm")}
        </button>
      </div>
    </div>
  );
}
