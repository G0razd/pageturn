import { PasswordForm } from "../ui/PasswordForm.tsx";
import type { PasswordQuestion } from "../ui/usePasswordQuestion.ts";
import "./remote.css";

export function EmbedStatus({
  busy,
  question,
  error,
}: {
  busy: string | null;
  question: PasswordQuestion | null;
  error: string | null;
}) {
  return (
    <div className="pt-opening">
      <div className="pt-embed-status">
        {question && <PasswordForm question={question} takeFocus={false} />}
        {busy && !question && (
          <p className="pt-status" role="status">
            <span className="pt-spinner" aria-hidden="true" /> {busy}
          </p>
        )}
        {error && (
          <p className="pt-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
