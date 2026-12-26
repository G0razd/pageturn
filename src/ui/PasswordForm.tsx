import { useId, useState } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import type { PasswordQuestion } from "./usePasswordQuestion.ts";

export function PasswordForm({
  question,
  takeFocus = true,
}: {
  question: PasswordQuestion;
  takeFocus?: boolean;
}) {
  const t = useT();
  const id = useId();
  const [password, setPassword] = useState("");
  return (
    <form
      className="pt-password"
      aria-labelledby={`${id}-title`}
      onSubmit={(event) => {
        event.preventDefault();
        if (password) question.answer(password);
      }}
    >
      <h2 id={`${id}-title`}>{t("password.title")}</h2>
      <label htmlFor={`${id}-field`}>{t("password.label")}</label>
      <input
        id={`${id}-field`}
        type="password"
        autoComplete="off"
        autoFocus={takeFocus || question.wrong}
        value={password}
        aria-invalid={question.wrong}
        aria-describedby={question.wrong ? `${id}-wrong ${id}-note` : `${id}-note`}
        onChange={(event) => setPassword(event.target.value)}
      />
      {question.wrong && (
        <p id={`${id}-wrong`} className="pt-error" role="alert">
          {t("password.wrong")}
        </p>
      )}
      <p id={`${id}-note`} className="pt-muted">
        {t("password.note")}
      </p>
      <div className="pt-password-actions">
        {question.leave && (
          <button className="pt-button secondary" type="button" onClick={question.leave}>
            {t("export.cancel")}
          </button>
        )}
        <button className="pt-button" type="submit" disabled={!password}>
          {t("home.linkOpen")}
        </button>
      </div>
    </form>
  );
}
