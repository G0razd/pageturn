import { useMemo, useRef, useState } from "react";
import { downloadBlob } from "../export/download.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { useDebounced } from "../reader/useDebounced.ts";
import { countInBook, type BookText } from "./applyToBook.ts";
import { BUILTIN_FIXES, suggestedFixes } from "./builtins.ts";
import { cleanRuleSet, initialDraft, ruleSetFromData } from "./draft.ts";
import { RuleRow } from "./RuleRow.tsx";
import { emptyRule, previewMatches, type TextRuleSet } from "./rules.ts";
import { parseRuleSetJson, ruleSetToJson, type RuleSetData } from "./ruleSetJson.ts";
import { SavedRuleSets } from "./SavedRuleSets.tsx";
import { SubmitRules } from "./SubmitRules.tsx";
import "./textRules.css";

const PREVIEW_LIMIT = 5;
const PREVIEW_DELAY_MS = 250;

const newId = () => crypto.randomUUID();

function fileName(set: TextRuleSet): string {
  const stem = (set.name || "rules").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  return `${stem || "rules"}.pageturn-rules.json`;
}

export function TextRulesPanel({
  base,
  unit,
  sets,
  bookId,
  language,
  format,
  encoding,
  onSave,
  onRemove,
}: {
  base: BookText;
  unit: number;
  sets: TextRuleSet[];
  bookId?: string;
  language?: string;
  format: string;
  encoding: string;
  onSave(set: TextRuleSet): Promise<void>;
  onRemove(id: string): Promise<void>;
}) {
  const t = useT();
  const [draft, setDraft] = useState(() => initialDraft(sets, newId(), bookId, language));
  const [message, setMessage] = useState("");
  const importInput = useRef<HTMLInputElement>(null);
  const rules = useDebounced(draft.rules, PREVIEW_DELAY_MS);
  const chapterText = base.chapters[unit]?.text ?? "";
  const previews = useMemo(() => previewMatches(chapterText, rules, PREVIEW_LIMIT), [chapterText, rules]);
  const counts = useMemo(() => rules.map((rule) => countInBook(base.chapters, rule)), [base, rules]);
  const suggestions = useMemo(() => suggestedFixes(BUILTIN_FIXES, base.chapters, language), [base, language]);
  const saved = sets.find((set) => set.id === draft.id);
  const applied = saved?.enabled ?? false;

  const updateRule = (index: number, next: TextRuleSet["rules"][number] | null) =>
    setDraft((current) => ({
      ...current,
      rules: next
        ? current.rules.map((rule, at) => (at === index ? next : rule))
        : current.rules.filter((_, at) => at !== index),
    }));

  const persist = async (set: TextRuleSet, done: string) => {
    const clean = cleanRuleSet(set);
    await onSave(clean);
    setDraft({ ...clean, rules: clean.rules.length ? clean.rules : [emptyRule()] });
    setMessage(done);
  };

  const load = (data: RuleSetData) => {
    setDraft(ruleSetFromData(data, newId(), bookId, language));
    setMessage("");
  };

  const importFile = async (file: File) => {
    try {
      load(parseRuleSetJson(await file.text()));
    } catch (error) {
      setMessage(
        t("rules.importFailed", { message: error instanceof Error ? error.message : String(error) }),
      );
    }
  };

  const exportSet = (set: TextRuleSet) =>
    downloadBlob(new Blob([ruleSetToJson(set)], { type: "application/json" }), fileName(set));

  return (
    <div className="pt-rules">
      <p className="pt-muted pt-rules-note">{t("rules.intro")}</p>

      {suggestions.length > 0 && (
        <section className="pt-rules-section">
          <h3>{t("rules.suggested")}</h3>
          <ul className="pt-rule-suggestions">
            {suggestions.map((fix) => (
              <li key={fix.id}>
                <span>{fix.name}</span>
                <button className="pt-link-button" onClick={() => load(fix)}>
                  {t("rules.useSuggestion")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="pt-rules-section">
        <label className="pt-rule-field">
          <span>{t("rules.name")}</span>
          <input
            value={draft.name}
            placeholder={t("rules.namePlaceholder")}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </label>
        <div className="pt-rule-meta">
          <label className="pt-rule-field">
            <span>{t("rules.scope")}</span>
            <select
              value={draft.scope}
              onChange={(event) =>
                setDraft({ ...draft, scope: event.target.value === "book" && bookId ? "book" : "all" })
              }
            >
              {bookId && <option value="book">{t("rules.scopeBook")}</option>}
              <option value="all">{t("rules.scopeAll")}</option>
            </select>
          </label>
          <label className="pt-rule-field pt-rule-language">
            <span>{t("rules.language")}</span>
            <input
              value={draft.language}
              maxLength={12}
              spellCheck={false}
              onChange={(event) => setDraft({ ...draft, language: event.target.value.trim() })}
            />
          </label>
        </div>
        <ol className="pt-rule-list">
          {draft.rules.map((rule, index) => (
            <RuleRow
              key={index}
              rule={rule}
              count={counts[index] ?? 0}
              onChange={(next) => updateRule(index, next)}
              onRemove={() => updateRule(index, null)}
            />
          ))}
        </ol>
        <button
          className="pt-link-button"
          onClick={() => setDraft({ ...draft, rules: [...draft.rules, emptyRule()] })}
        >
          {t("rules.addRule")}
        </button>
      </section>

      <section className="pt-rules-section" aria-live="polite">
        <h3>{t("rules.preview")}</h3>
        {previews.length ? (
          <ul className="pt-rule-previews">
            {previews.map((preview, index) => (
              <li key={index}>
                <del>{preview.before}</del>
                <ins>{preview.after}</ins>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pt-muted pt-rules-note">{t("rules.previewNone")}</p>
        )}
      </section>

      <div className="pt-rules-actions">
        <button
          className="pt-button"
          disabled={!draft.rules.some((rule) => rule.find)}
          onClick={() => void persist({ ...draft, enabled: true }, t("rules.applied"))}
        >
          {t("rules.apply")}
        </button>
        {applied && (
          <button
            className="pt-button secondary"
            onClick={() => void persist({ ...draft, enabled: false }, t("rules.undone"))}
          >
            {t("rules.undo")}
          </button>
        )}
        <button className="pt-link-button" onClick={() => exportSet(cleanRuleSet(draft))}>
          {t("rules.export")}
        </button>
        <button className="pt-link-button" onClick={() => importInput.current?.click()}>
          {t("rules.import")}
        </button>
        <input
          ref={importInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void importFile(file);
          }}
        />
      </div>
      {message && (
        <p className="pt-muted pt-rules-note" role="status">
          {message}
        </p>
      )}

      <SavedRuleSets
        sets={sets}
        editing={draft.id}
        onToggle={(set, enabled) => void onSave({ ...set, enabled })}
        onEdit={(set) => {
          setDraft(set);
          setMessage("");
        }}
        onExport={exportSet}
        onDelete={(set) => {
          void onRemove(set.id);
          if (set.id === draft.id) setDraft(initialDraft([], newId(), bookId, language));
        }}
      />

      <SubmitRules
        set={cleanRuleSet(draft)}
        language={language ?? ""}
        format={format}
        encoding={encoding}
        sampleSnippet={previews[0]?.before ?? ""}
      />
    </div>
  );
}
