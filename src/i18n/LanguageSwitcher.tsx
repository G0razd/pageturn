import { Icon } from "../ui/Icon.tsx";
import { useLocale, useT } from "./I18nProvider.tsx";
import { LOCALES, type Locale } from "./locales.ts";

export function LanguageSelect({ label }: { label?: string }) {
  const { locale, setLocale } = useLocale();
  return (
    <select value={locale} aria-label={label} onChange={(event) => setLocale(event.target.value as Locale)}>
      {LOCALES.map((item) => (
        <option key={item.code} value={item.code} lang={item.code}>
          {item.name}
        </option>
      ))}
    </select>
  );
}

export function LanguageSwitcher() {
  const t = useT();
  const { locale } = useLocale();
  return (
    <span className="pt-language" title={t("nav.language")}>
      <Icon name="globe" />
      <span className="pt-language-code" aria-hidden="true">
        {locale.toUpperCase()}
      </span>
      <LanguageSelect label={t("nav.language")} />
    </span>
  );
}
