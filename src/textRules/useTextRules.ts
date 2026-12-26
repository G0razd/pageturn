import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Book } from "../book/types.ts";
import {
  activeRules,
  applyRulesToBook,
  bookText,
  runsInLanguage,
  setsForBook,
  type BookText,
} from "./applyToBook.ts";
import { upsertRuleSet } from "./draft.ts";
import type { TextRuleSet } from "./rules.ts";
import { deleteRuleSet, listRuleSets, saveRuleSet } from "./store.ts";

export interface TextRulesState {
  base: BookText | null;
  sets: TextRuleSet[];
  unusedSets: TextRuleSet[];
  version: number;
  save(set: TextRuleSet): Promise<void>;
  remove(id: string): Promise<void>;
  changeBase(change: () => void): void;
}

export function useTextRules(book: Book, bookId: string | undefined): TextRulesState {
  const reflow = book.kind === "reflow" ? book : null;
  const base = useRef<BookText | null>(reflow ? bookText(reflow) : null);
  const [sets, setSets] = useState<TextRuleSet[]>([]);
  const [version, setVersion] = useState(0);
  const latestSets = useRef(sets);
  latestSets.current = sets;
  const language = reflow?.language;
  const running = useCallback(
    (all: TextRuleSet[]) => all.filter((set) => runsInLanguage(set, language)),
    [language],
  );

  const apply = useCallback(
    (next: TextRuleSet[]) => {
      if (!reflow || !base.current) return;
      Object.assign(reflow, applyRulesToBook(base.current, activeRules(running(next))));
      setVersion((value) => value + 1);
    },
    [reflow, running],
  );

  useEffect(() => {
    if (!reflow) return;
    let live = true;
    listRuleSets()
      .then((all) => {
        if (!live) return;
        const mine = setsForBook(all, bookId);
        setSets(mine);
        if (activeRules(running(mine)).length) apply(mine);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [reflow, bookId, apply, running]);

  useEffect(
    () => () => {
      if (reflow && base.current) Object.assign(reflow, base.current);
    },
    [reflow],
  );

  const update = useCallback(
    (next: TextRuleSet[]) => {
      setSets(next);
      apply(next);
    },
    [apply],
  );

  const save = useCallback(
    async (set: TextRuleSet) => {
      await saveRuleSet(set);
      update(upsertRuleSet(latestSets.current, set));
    },
    [update],
  );

  const remove = useCallback(
    async (id: string) => {
      await deleteRuleSet(id);
      update(latestSets.current.filter((set) => set.id !== id));
    },
    [update],
  );

  const changeBase = useCallback(
    (change: () => void) => {
      if (reflow && base.current) Object.assign(reflow, base.current);
      change();
      if (!reflow) return;
      base.current = bookText(reflow);
      apply(latestSets.current);
    },
    [reflow, apply],
  );

  const [usedSets, unusedSets] = useMemo(() => {
    const used = running(sets);
    return [used, sets.filter((set) => !used.includes(set))];
  }, [sets, running]);

  return { base: base.current, sets: usedSets, unusedSets, version, save, remove, changeBase };
}
