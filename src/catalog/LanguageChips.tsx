import { useCallback, useRef, useState } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { LOCALES, type Locale } from "../i18n/locales.ts";
import { Icon } from "../ui/Icon.tsx";
import { useDismiss } from "../ui/useDismiss.ts";
import { CATALOG_LANGUAGES, booksIn } from "./freeBooks.ts";

export const languageName = (code: Locale) => LOCALES.find((locale) => locale.code === code)?.name ?? code;

const bringIntoView = (menu: HTMLElement | null) => menu?.scrollIntoView({ block: "nearest" });

export function LanguageChips({
  shown,
  onAdd,
  onRemove,
}: {
  shown: readonly Locale[];
  onAdd(code: Locale): void;
  onRemove(code: Locale): void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    if (picker.current?.contains(document.activeElement)) trigger.current?.focus();
    setOpen(false);
  }, []);
  useDismiss(picker, open, close);

  return (
    <div className="pt-language-chips" role="group" aria-label={t("nav.language")}>
      {shown.map((code) => (
        <span className="pt-language-chip" key={code}>
          <span lang={code}>{languageName(code)}</span>
          {shown.length > 1 && (
            <button
              onClick={() => {
                onRemove(code);
                trigger.current?.focus();
              }}
              aria-label={t("catalog.removeLanguage", { language: languageName(code) })}
            >
              <Icon name="close" />
            </button>
          )}
        </span>
      ))}
      <div ref={picker}>
        <button className="pt-language-add" ref={trigger} onClick={() => setOpen(!open)} aria-expanded={open}>
          <span aria-hidden="true">+</span> {t("catalog.addLanguage")}
        </button>
        {open && (
          <div
            className="pt-language-menu"
            ref={bringIntoView}
            role="group"
            aria-label={t("catalog.addLanguage")}
          >
            {CATALOG_LANGUAGES.map((code) => (
              <button
                className="pt-menu-item"
                key={code}
                disabled={shown.includes(code)}
                onClick={() => {
                  onAdd(code);
                  close();
                }}
              >
                <span lang={code}>{languageName(code)}</span>
                <span className="pt-muted">{t("shelf.bookCount", { count: booksIn(code).length })}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
