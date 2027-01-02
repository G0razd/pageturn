import { useT } from "../i18n/I18nProvider.tsx";
import type { MessageKey } from "../i18n/messages/en.ts";
import { CONVERT_HASH } from "../convert/route.ts";
import { Icon } from "../ui/Icon.tsx";
import type { ExportState } from "./exportController.ts";
import { ExportStatus } from "./ExportStatus.tsx";
import type { ExportFormat } from "./formats.ts";
import { PrintOptionsForm } from "./PrintOptionsForm.tsx";
import { usePrintSetup } from "./usePrintSetup.ts";
import "./export.css";

const LABELS: Record<ExportFormat, MessageKey> = {
  copy: "export.copy",
  txt: "export.txt",
  md: "export.md",
  html: "export.html",
  epub: "export.epub",
  "pdf-print": "export.pdfPrint",
  "pdf-original": "export.pdfOriginal",
};

export function ExportPanel({
  formats,
  pagesOnly,
  state,
  onRun,
  onCancel,
  onCopy,
}: {
  formats: ExportFormat[];
  pagesOnly: boolean;
  state: ExportState;
  onRun(format: ExportFormat): void;
  onCancel(): void;
  onCopy(text: string): void;
}) {
  const t = useT();
  const running = state.status === "running";
  const print = usePrintSetup();
  const printable = formats.includes("pdf-print");
  return (
    <div className="pt-export">
      <ul className="pt-export-list">
        {formats.map((format) => (
          <li key={format}>
            <button
              className="pt-button secondary"
              onClick={() => onRun(format)}
              disabled={running}
              aria-busy={running && state.key === format}
            >
              {t(LABELS[format])}
            </button>
          </li>
        ))}
      </ul>
      {printable && <p className="pt-muted pt-export-note">{t("export.pdfNote")}</p>}
      {printable && (
        <PrintOptionsForm options={print.setup.options} onChange={print.update} pagesOnly={pagesOnly} />
      )}
      <ExportStatus state={state} onCancel={onCancel} onCopy={onCopy} />
      <a className="pt-link-button pt-export-convert" href={CONVERT_HASH}>
        <Icon name="convert" /> {t("export.convertAnother")}
      </a>
    </div>
  );
}
