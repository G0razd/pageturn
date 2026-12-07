import { useT } from "../i18n/I18nProvider.tsx";
import type { MessageKey } from "../i18n/messages/en.ts";
import { Segmented, Toggle } from "../reader/SettingControls.tsx";
import {
  PAPER_SIZES,
  PRINT_MARGINS,
  type PaperSize,
  type PrintMargins,
  type PrintOptions,
} from "./printOptions.ts";

const PAPER_LABELS: Record<PaperSize, MessageKey> = {
  a4: "export.printPaperA4",
  letter: "export.printPaperLetter",
  a5: "export.printPaperA5",
  "6x9": "export.printPaper6x9",
};

const MARGIN_LABELS: Record<PrintMargins, MessageKey> = {
  normal: "export.printMarginsNormal",
  narrow: "export.printMarginsNarrow",
};

export function PrintOptionsForm({
  options,
  onChange,
  pagesOnly = false,
}: {
  options: PrintOptions;
  onChange(patch: Partial<PrintOptions>): void;
  pagesOnly?: boolean;
}) {
  const t = useT();
  return (
    <fieldset className="pt-print-options">
      <legend>{t("export.printOptions")}</legend>
      <Segmented
        label={t("export.printPaper")}
        options={PAPER_SIZES.map((value) => ({ value, label: t(PAPER_LABELS[value]) }))}
        value={options.paper}
        onChange={(paper) => onChange({ paper })}
      />
      {!pagesOnly && (
        <>
          <Segmented
            label={t("export.printMargins")}
            options={PRINT_MARGINS.map((value) => ({ value, label: t(MARGIN_LABELS[value]) }))}
            value={options.margins}
            onChange={(margins) => onChange({ margins })}
          />
          <Toggle
            label={t("export.printHeader")}
            checked={options.header}
            onChange={(header) => onChange({ header })}
          />
          <Toggle
            label={t("export.printFooter")}
            checked={options.footer}
            onChange={(footer) => onChange({ footer })}
          />
          <Toggle label={t("export.printToc")} checked={options.toc} onChange={(toc) => onChange({ toc })} />
        </>
      )}
    </fieldset>
  );
}
