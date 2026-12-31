import { useMemo, useRef, useState } from "react";
import { downloadBlob } from "../export/download.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import { useDebounced } from "../reader/useDebounced.ts";
import { UndoNotice } from "../ui/UndoNotice.tsx";
import { countInBook, runsInLanguage, type BookText } from "./applyToBook.ts";
import { BUILTIN_FIXES, suggestedFixes } from "./builtins.ts";
import { cleanRuleSet, ruleSetFromData, withScope } from "./draft.ts";
import { ReplaceDraftQuestion } from "./ReplaceDraftQuestion.tsx";
import { RuleRow } from "./RuleRow.tsx";
import { emptyRule, previewMatches, type TextRuleSet } from "./rules.ts";
import { parseRuleSetJson, ruleSetToJson, type RuleSetData } from "./ruleSetJson.ts";
import { SavedRuleSets } from "./SavedRuleSets.tsx";
import { SubmitRules } from "./SubmitRules.tsx";
import type { RuleDraft } from "./useRuleDraft.ts";
import "./textRules.css";

const PREVIEW_LIMIT = 5;
const PREVIEW_DELAY_MS = 250;

function fileName(set: TextRuleSet): string {
  const stem = (set.name || "rules").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
  return `${stem || "rules"}.pageturn-rules.json`;
}

export function TextRulesPanel({
  base,
  unit,
  draft: ruleDraft,
  sets,
  unusedSets,
  bookId,
  language,
  format,
  encoding,
  deleted,
  onSave,
  onRemove,
  onRestore,
  onHoldDeleted,
}: {
  base: BookText;
  unit: number;
  draft: RuleDraft;
  sets: TextRuleSet[];
  unusedSets: TextRuleSet[];
  bookId?: string;
  language?: string;
  format: string;
  encoding: string;
  deleted: TextRuleSet[];
  onSave(set: TextRuleSet): Promise<boolean>;
  onRemove(set: TextRuleSet): Promise<boolean>;
  onRestore(set: TextRuleSet): Promise<boolean>;
  onHoldDeleted(id: string, held: boolean): void;
}) {
  const t = useT();
  const { set: draft, edit } = ruleDraft;
  const [replacement, setReplacement] = useState<TextRuleSet | null>(null);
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
    edit((current) => ({
      ...current,
      rules: next
        ? current.rules.map((rule, at) => (at === index ? next : rule))
        : current.rules.filter((_, at) => at !== index),
    }));

  const report = async (stored: Promise<boolean>, done: string, failed: string) =>
    setMessage((await stored) ? done : failed);

  const persist = (set: TextRuleSet, done: string) => {
    const clean = cleanRuleSet(set);
    const unused = clean.enabled && !runsInLanguage(clean, language);
    void report(onSave(clean), unused ? t("rules.savedUnused") : done, t("rules.notKept"));
    ruleDraft.open({ ...clean, rules: clean.rules.length ? clean.rules : [emptyRule()] });
    setReplacement(null);
  };

  const replaceDraft = (set: TextRuleSet) => {
    ruleDraft.open(set);
    setReplacement(null);
    setMessage("");
  };

  const requestDraft = (set: TextRuleSet) => (ruleDraft.changed ? setReplacement(set) : replaceDraft(set));

  const load = (data: RuleSetData) =>
    requestDraft(ruleSetFromData(data, crypto.randomUUID(), bookId, language));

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

  const savedSetActions = {
    editing: draft.id,
    onToggle: (set: TextRuleSet, enabled: boolean) =>
      void report(onSave({ ...set, enabled }), "", t("rules.notKept")),
    onEdit: requestDraft,
    onExport: exportSet,
    onDelete: (set: TextRuleSet) => {
      void report(onRemove(set), "", t("rules.notDeleted"));
      if (set.id === draft.id && !ruleDraft.changed) ruleDraft.clear();
      if (set.id === replacement?.id) setReplacement(null);
    },
  };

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
            onChange={(event) => edit((current) => ({ ...current, name: event.target.value }))}
          />
        </label>
        <div className="pt-rule-meta">
          <label className="pt-rule-field">
            <span>{t("rules.scope")}</span>
            <select
              value={draft.scope}
              onChange={(event) =>
                edit((current) => withScope(current, event.target.value === "book" ? "book" : "all", bookId))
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
              onChange={(event) => edit((current) => ({ ...current, language: event.target.value.trim() }))}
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
          onClick={() => edit((current) => ({ ...current, rules: [...current.rules, emptyRule()] }))}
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
          onClick={() => persist({ ...draft, enabled: true }, t("rules.applied"))}
        >
          {t("rules.apply")}
        </button>
        {applied && (
          <button
            className="pt-button secondary"
            onClick={() => persist({ ...draft, enabled: false }, t("rules.undone"))}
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

      <SavedRuleSets title={t("rules.saved")} sets={sets} {...savedSetActions} />
      <SavedRuleSets
        title={t("rules.unused")}
        note={t("rules.unusedNote")}
        sets={unusedSets}
        {...savedSetActions}
      />

      <SubmitRules
        set={cleanRuleSet(draft)}
        language={language ?? ""}
        format={format}
        encoding={encoding}
        sampleSnippet={previews[0]?.before ?? ""}
      />

      <div className="pt-rules-foot">
        {replacement && (
          <ReplaceDraftQuestion
            onReplace={() => replaceDraft(replacement)}
            onKeep={() => setReplacement(null)}
          />
        )}
        <UndoNotice
          className="pt-rules-deleted"
          items={deleted}
          text={({ name }) => t("rules.deleted", { name: name || t("rules.untitled") })}
          onUndo={(set) => void report(onRestore(set), "", t("rules.notKept"))}
          onHold={onHoldDeleted}
        />
      </div>
    </div>
  );
}
