import { Icon } from "../ui/Icon.tsx";
import { useLocale, useT } from "./I18nProvider.tsx";
import { LOCALES, type Locale } from "./locales.ts";

export function LanguageSelect() {
  const { locale, setLocale } = useLocale();
  return (
    <select value={locale} onChange={(event) => setLocale(event.target.value as Locale)}>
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
  return (
    <label className="pt-language">
      <Icon name="globe" />
      <span className="pt-visually-hidden">{t("nav.language")}</span>
      <LanguageSelect />
    </label>
  );
}
