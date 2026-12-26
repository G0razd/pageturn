import { useCallback, useState } from "react";
import { hasChanges, initialDraft, newRuleSet } from "./draft.ts";
import type { TextRuleSet } from "./rules.ts";

interface OpenDraft {
  set: TextRuleSet;
  origin: TextRuleSet;
}

export interface RuleDraft {
  set: TextRuleSet;
  changed: boolean;
  edit(change: (set: TextRuleSet) => TextRuleSet): void;
  open(set: TextRuleSet): void;
  clear(): void;
}

const newId = () => crypto.randomUUID();

export function useRuleDraft(
  sets: readonly TextRuleSet[],
  bookId: string | undefined,
  language: string | undefined,
): RuleDraft {
  const [firstId] = useState(newId);
  const [opened, setOpened] = useState<OpenDraft | null>(null);
  const initial = initialDraft(sets, firstId, bookId, language);
  const { set, origin } = opened ?? { set: initial, origin: initial };

  const edit = (change: (set: TextRuleSet) => TextRuleSet) =>
    setOpened((current) => {
      const from = current ?? { set: initial, origin: initial };
      return { ...from, set: change(from.set) };
    });
  const open = useCallback((next: TextRuleSet) => setOpened({ set: next, origin: next }), []);
  const clear = () => open(newRuleSet(newId(), bookId, language));

  return { set, changed: hasChanges(set, origin), edit, open, clear };
}
