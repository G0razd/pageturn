import { useState } from "react";
import { copyAllText } from "../export/download.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { ruleSetToJson } from "./ruleSetJson.ts";
import type { TextRuleSet } from "./rules.ts";
import { issueLink } from "./submit.ts";

export function SubmitRules({
  set,
  language,
  format,
  encoding,
  sampleSnippet,
}: {
  set: TextRuleSet;
  language: string;
  format: string;
  encoding: string;
  sampleSnippet: string;
}) {
  const t = useT();
  const [withSnippet, setWithSnippet] = useState(false);
  const [snippet, setSnippet] = useState(sampleSnippet);
  const [copied, setCopied] = useState(false);
  const usable = set.rules.some((rule) => rule.find);

  const submit = async () => {
    const link = issueLink({
      set,
      language,
      format,
      encoding,
      snippet: withSnippet ? snippet.trim() : undefined,
    });
    if (!link.complete) {
      await copyAllText(ruleSetToJson(set)).catch(() => undefined);
      setCopied(true);
    }
    window.open(link.url, "_blank", "noopener");
  };

  return (
    <section className="pt-rules-section">
      <h3>{t("rules.share")}</h3>
      <p className="pt-muted pt-rules-note">{t("rules.shareNote")}</p>
      <label className="pt-rules-check">
        <input
          type="checkbox"
          checked={withSnippet}
          onChange={(event) => {
            setWithSnippet(event.target.checked);
            if (event.target.checked && !snippet) setSnippet(sampleSnippet);
          }}
        />
        {t("rules.addSnippet")}
      </label>
      {withSnippet && (
        <label className="pt-rule-field">
          <span>{t("rules.snippetLabel")}</span>
          <textarea rows={3} value={snippet} onChange={(event) => setSnippet(event.target.value)} />
        </label>
      )}
      <button className="pt-button secondary" disabled={!usable} onClick={() => void submit()}>
        {t("rules.submit")}
      </button>
      {copied && (
        <p className="pt-muted pt-rules-note" role="status">
          {t("rules.submitCopied")}
        </p>
      )}
    </section>
  );
}
