import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { cleanFileName } from "../book/displayTitle.ts";
import { ACCEPTED_EXTENSIONS, detectFormat } from "../book/open.ts";
import { ExportStatus } from "../export/ExportStatus.tsx";
import { PrintOptionsForm } from "../export/PrintOptionsForm.tsx";
import { isPicturesOnly } from "../export/printOptions.ts";
import { PrintPreview } from "../export/PrintPreview.tsx";
import { buildPreviewDocument } from "../export/printPreview.ts";
import { usePrintSetup } from "../export/usePrintSetup.ts";
import { useExport } from "../export/useExport.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { LanguageSwitcher } from "../i18n/LanguageSwitcher.tsx";
import { useSettings } from "../reader/settings.ts";
import { Icon } from "../ui/Icon.tsx";
import { PasswordForm } from "../ui/PasswordForm.tsx";
import { SiteFooter } from "../ui/SiteFooter.tsx";
import { usePasswordQuestion } from "../ui/usePasswordQuestion.ts";
import { convertFile } from "./convertFile.ts";
import { usePreviewBook } from "./usePreviewBook.ts";
import { CONVERT_TARGETS, type ConvertRoute, type ConvertTarget } from "./route.ts";
import "./convert.css";

const TARGET_NAMES: Record<ConvertTarget, string> = {
  epub: "EPUB",
  pdf: "PDF",
  txt: "TXT",
  md: "Markdown",
  html: "HTML",
};

type Picked = { file: File; format: string | null | undefined } | null;

export function Converter({ route }: { route: ConvertRoute }) {
  const t = useT();
  const [{ cleanTitles }] = useSettings();
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Picked>(null);
  const [target, setTarget] = useState<ConvertTarget>(route.to ?? "epub");
  const [dragging, setDragging] = useState(false);
  const { state, start, cancel, reset } = useExport();
  const { question, askUntil } = usePasswordQuestion();
  const running = state.status === "running";
  const print = usePrintSetup();
  const printing = target === "pdf" && picked?.format !== "pdf";
  const previewBook = usePreviewBook(picked?.file ?? null, picked?.format, printing);
  const previewHtml = useMemo(
    () => (previewBook ? buildPreviewDocument(previewBook, print.setup) : null),
    [previewBook, print.setup],
  );

  useEffect(() => {
    if (route.to) setTarget(route.to);
  }, [route.to]);

  const choose = (file: File | undefined) => {
    if (!file || running) return;
    reset();
    setPicked({ file, format: undefined });
    void detectFormat(file, file.name).then((format) =>
      setPicked((current) => (current?.file === file ? { file, format } : current)),
    );
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    choose(event.dataTransfer.files[0]);
  };

  const unsupported = picked?.format === null;
  const ready = !!picked?.format && !running;

  return (
    <div
      className={`pt-library pt-convert${dragging ? " dragging" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <header className="pt-brandbar">
        <a className="pt-brand" href="#/">
          <img src="/icon.svg" alt="" width={28} height={28} />
          Pageturn
        </a>
        <nav>
          <a className="pt-link-button" href="#/">
            <Icon name="back" /> <span className="pt-nav-label">{t("nav.home")}</span>
          </a>
          <LanguageSwitcher />
        </nav>
      </header>

      <main className="pt-convert-main">
        <h1>{t("convert.title")}</h1>
        <p className="pt-muted">{t("convert.intro")}</p>

        <section className="pt-convert-drop">
          <button className="pt-button" onClick={() => input.current?.click()} disabled={running}>
            <Icon name="upload" /> {t("convert.choose")}
          </button>
          <p className="pt-muted">{t("convert.dropHere")}</p>
          {route.from && !picked && <p className="pt-muted">{t("convert.expected", { from: route.from })}</p>}
          {picked && (
            <p className="pt-convert-file">
              <strong>{cleanTitles ? cleanFileName(picked.file.name) : picked.file.name}</strong>
              {picked.format && (
                <span className="pt-muted">
                  {" "}
                  · {t("convert.detected", { format: picked.format.toUpperCase() })}
                </span>
              )}
            </p>
          )}
        </section>

        <div className="pt-convert-controls">
          <label htmlFor="pt-convert-target">{t("convert.target")}</label>
          <select
            id="pt-convert-target"
            value={target}
            disabled={running}
            onChange={(event) => setTarget(event.target.value as ConvertTarget)}
          >
            {CONVERT_TARGETS.map((name) => (
              <option key={name} value={name}>
                {TARGET_NAMES[name]}
              </option>
            ))}
          </select>
          <button
            className="pt-button"
            disabled={!ready}
            onClick={() =>
              picked &&
              start(target, (context) =>
                convertFile(
                  picked.file,
                  picked.file.name,
                  target,
                  { ...context, askPassword: askUntil(context.signal, cancel) },
                  print.setup,
                ),
              )
            }
          >
            <Icon name="convert" /> {t("convert.action")}
          </button>
        </div>

        {printing && (
          <PrintOptionsForm
            options={print.setup.options}
            onChange={print.update}
            pagesOnly={isPicturesOnly(picked?.format) || !!previewBook?.pageImages}
          />
        )}
        {printing && previewHtml && <PrintPreview html={previewHtml} setup={print.setup} />}

        {unsupported && <p className="pt-error">{t("convert.unsupported")}</p>}
        {question ? <PasswordForm question={question} /> : <ExportStatus state={state} onCancel={cancel} />}
      </main>

      <SiteFooter />

      <input
        ref={input}
        type="file"
        hidden
        accept={route.from ? `.${route.from}` : ACCEPTED_EXTENSIONS.join(",")}
        onChange={(event) => {
          choose(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      <div className="pt-drop-overlay" aria-hidden="true">
        <p>{t("convert.dropToConvert")}</p>
      </div>
    </div>
  );
}
