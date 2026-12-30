import { useState } from "react";
import { useT } from "../i18n/I18nProvider.tsx";
import type { SyncClient } from "./client.ts";
import { useAction } from "./useAction.ts";

export function CodeForm({ client, sentTo }: { client: SyncClient; sentTo: string }) {
  const t = useT();
  const { busy, problem, act } = useAction();
  const [code, setCode] = useState("");
  const digits = code.replace(/\D/g, "");
  return (
    <form
      className="pt-sync-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (digits.length === 6) void act(() => client.confirm(digits));
      }}
    >
      <p>{t("sync.codeSent", { email: sentTo })}</p>
      <label htmlFor="pt-sync-code">{t("sync.code")}</label>
      <input
        id="pt-sync-code"
        className="pt-sync-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        value={code}
        aria-invalid={problem === "sync.wrongCode"}
        aria-describedby={problem ? "pt-sync-problem" : undefined}
        onChange={(event) => setCode(event.target.value)}
      />
      {problem && (
        <p id="pt-sync-problem" className="pt-error" role="alert">
          {t(problem)}
        </p>
      )}
      <div className="pt-sync-actions">
        <button className="pt-button" type="submit" disabled={busy || digits.length !== 6}>
          {t("sync.confirm")}
        </button>
        <button
          className="pt-button secondary"
          type="button"
          disabled={busy}
          onClick={() => void act(client.forgetCode)}
        >
          {t("sync.newCode")}
        </button>
      </div>
    </form>
  );
}
