import "../handover/handover.css";
import { useT } from "../i18n/I18nProvider.tsx";
import { Icon } from "../ui/Icon.tsx";
import { useBringBooks } from "./useBringBooks.ts";

export function BringBooks({ onBrought }: { onBrought(): void }) {
  const t = useT();
  const { state, start, leave } = useBringBooks(onBrought);
  return (
    <main className="pt-handover" aria-live="polite">
      <Icon name="book" />
      {state.step === "waiting" && (
        <>
          <h1>{t("bring.waiting")}</h1>
          <p>{t("bring.waitingHelp")}</p>
          <button className="pt-button" onClick={() => void start()}>
            {t("bring.openAgain")}
          </button>
          <button className="pt-button secondary" onClick={leave}>
            {t("export.cancel")}
          </button>
        </>
      )}
      {state.step === "receiving" && (
        <>
          <h1>{t("bring.receiving")}</h1>
          <progress value={state.fraction ?? undefined} />
          <button className="pt-button secondary" onClick={leave}>
            {t("export.cancel")}
          </button>
        </>
      )}
      {state.step === "adding" && (
        <>
          <h1>{t("bring.adding", { done: state.done, total: state.total })}</h1>
          <progress value={state.done} max={state.total} />
        </>
      )}
      {state.step === "done" && (
        <>
          <h1>{t("bring.done", { count: state.count })}</h1>
          {state.behind.length > 0 && (
            <>
              <p role="alert">{t("bring.behind", { titles: state.behind.join(", ") })}</p>
              <button className="pt-button secondary" onClick={() => void start()}>
                {t("bring.again")}
              </button>
            </>
          )}
          <button className="pt-button" onClick={leave}>
            {t("bring.show")}
          </button>
        </>
      )}
      {state.step === "failed" && (
        <>
          <h1>{t("bring.failed")}</h1>
          <p>{t("bring.failedHelp")}</p>
          <button className="pt-button" onClick={() => void start()}>
            {t("bring.again")}
          </button>
          <button className="pt-button secondary" onClick={leave}>
            {t("export.cancel")}
          </button>
        </>
      )}
    </main>
  );
}
