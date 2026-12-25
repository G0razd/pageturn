import { useT } from "../i18n/I18nProvider.tsx";
import { isHardToRead, withReadableText, type OwnColors } from "./ownColors.ts";

export function OwnColorsControl({
  colors,
  onChange,
}: {
  colors: OwnColors;
  onChange(colors: OwnColors): void;
}) {
  const t = useT();
  return (
    <div className="pt-own-colors">
      <label>
        <input
          type="color"
          value={colors.background}
          onChange={(event) => onChange({ ...colors, background: event.target.value })}
        />
        {t("ownColors.background")}
      </label>
      <label>
        <input
          type="color"
          value={colors.text}
          onChange={(event) => onChange({ ...colors, text: event.target.value })}
        />
        {t("ownColors.text")}
      </label>
      <div className="pt-own-colors-warning" role="status">
        {isHardToRead(colors) && (
          <>
            <p>{t("ownColors.hard")}</p>
            <button onClick={() => onChange(withReadableText(colors))}>{t("ownColors.fix")}</button>
          </>
        )}
      </div>
    </div>
  );
}
