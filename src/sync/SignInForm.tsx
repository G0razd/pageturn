import { useState } from "react";
import { useLocale, useT } from "../i18n/I18nProvider.tsx";
import { privacyHref, termsHref } from "../ui/siteLinks.ts";
import type { SyncClient } from "./client.ts";
import { useAction } from "./useAction.ts";

const looksLikeEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text);

export function SignInForm({ client, ended }: { client: SyncClient; ended: string | null }) {
  const t = useT();
  const { locale } = useLocale();
  const { busy, problem, setProblem, act } = useAction();
  const [email, setEmail] = useState(ended ?? "");
  const [isOldEnough, setOldEnough] = useState(false);
  return (
    <form
      className="pt-sync-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!looksLikeEmail(email.trim())) setProblem("sync.badEmail");
        else if (!isOldEnough) setProblem("sync.tooYoung");
        else void act(() => client.sendCode(email.trim(), locale));
      }}
    >
      {ended && <p>{t("sync.ended")}</p>}
      <label htmlFor="pt-sync-email">{t("sync.email")}</label>
      <input
        id="pt-sync-email"
        type="email"
        autoComplete="email"
        value={email}
        aria-invalid={problem === "sync.badEmail"}
        aria-describedby={problem ? "pt-sync-problem" : undefined}
        onChange={(event) => setEmail(event.target.value)}
      />
      <label className="pt-sync-age">
        <input
          type="checkbox"
          checked={isOldEnough}
          onChange={(event) => setOldEnough(event.target.checked)}
        />
        {t("sync.age")}
      </label>
      {problem && (
        <p id="pt-sync-problem" className="pt-error" role="alert">
          {t(problem)}
        </p>
      )}
      <p className="pt-muted">
        {t("sync.accept")}{" "}
        <a href={termsHref(locale)} target="_blank" rel="noopener">
          {t("sync.terms")}
        </a>
        {" · "}
        <a href={privacyHref(locale)} target="_blank" rel="noopener">
          {t("sync.privacy")}
        </a>
      </p>
      <button className="pt-button" type="submit" disabled={busy}>
        {t(busy ? "sync.sending" : "sync.sendCode")}
      </button>
    </form>
  );
}
