import { useT } from "../i18n/I18nProvider.tsx";
import type { ExportState } from "./exportController.ts";
import "./export.css";

export function ExportStatus({
  state,
  onCancel,
  onCopy,
}: {
  state: ExportState;
  onCancel(): void;
  onCopy?(text: string): void;
}) {
  const t = useT();
  if (state.status === "idle") return null;
  if (state.status === "running") {
    const { progress } = state;
    const fraction = progress && progress.total > 0 ? progress.done / progress.total : null;
    return (
      <div className="pt-export-status" role="status">
        <p>
          {progress ? t("export.pages", { done: progress.done, total: progress.total }) : t("export.working")}
        </p>
        <div className={fraction === null ? "pt-meter pt-meter-busy" : "pt-meter"}>
          <span style={fraction === null ? undefined : { transform: `scaleX(${fraction})` }} />
        </div>
        <button className="pt-button secondary" onClick={onCancel}>
          {t("export.cancel")}
        </button>
      </div>
    );
  }
  if (state.status === "copyReady")
    return (
      <div className="pt-export-status" role="alert">
        <p>{t("export.copyReady")}</p>
        <button className="pt-button" onClick={() => onCopy?.(state.text)}>
          {t("share.copy")}
        </button>
      </div>
    );
  if (state.status === "failed")
    return (
      <p className="pt-error" role="alert">
        {t("export.failed", { message: state.message })}
      </p>
    );
  const text =
    state.status === "cancelled"
      ? t("export.cancelled")
      : state.result.kind === "downloaded"
        ? t("export.saved", { name: state.result.fileName })
        : state.result.kind === "printed"
          ? t("export.printed")
          : t("export.copied");
  return (
    <p className="pt-export-done" role="status">
      {text}
    </p>
  );
}
