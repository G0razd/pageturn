import { useLayoutEffect, useRef, useState } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import { pageGeometry, type PrintSetup } from "./printOptions.ts";
import { previewSize } from "./printPreview.ts";

export function PrintPreview({ html, setup }: { html: string; setup: PrintSetup }) {
  const t = useT();
  const frame = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(0);
  const size = previewSize(pageGeometry(setup.options));
  const scale = available > 0 ? Math.min(1, available / size.width) : 0;

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const measure = () => setAvailable(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <figure className="pt-print-preview">
      <div ref={frame} className="pt-print-preview-frame" style={{ height: Math.ceil(size.height * scale) }}>
        {scale > 0 && (
          <iframe
            title={t("export.printPreview")}
            srcDoc={html}
            sandbox="allow-same-origin"
            tabIndex={-1}
            style={{ width: size.width, height: size.height, transform: `scale(${scale})` }}
          />
        )}
      </div>
      <figcaption className="pt-muted">{t("export.printPreviewNote")}</figcaption>
    </figure>
  );
}
