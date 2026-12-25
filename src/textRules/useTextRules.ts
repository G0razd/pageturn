import { useCallback, useEffect, useRef, useState } from "react";
import type { Book } from "../book/types.ts";
import { activeRules, applyRulesToBook, bookText, setsForBook, type BookText } from "./applyToBook.ts";
import { upsertRuleSet } from "./draft.ts";
import type { TextRuleSet } from "./rules.ts";
import { deleteRuleSet, listRuleSets, saveRuleSet } from "./store.ts";

export interface TextRulesState {
  base: BookText | null;
  sets: TextRuleSet[];
  version: number;
  loaded: boolean;
  save(set: TextRuleSet): Promise<void>;
  remove(id: string): Promise<void>;
  changeBase(change: () => void): void;
}

export function useTextRules(book: Book, bookId: string | undefined): TextRulesState {
  const reflow = book.kind === "reflow" ? book : null;
  const base = useRef<BookText | null>(reflow ? bookText(reflow) : null);
  const [sets, setSets] = useState<TextRuleSet[]>([]);
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const latestSets = useRef(sets);
  latestSets.current = sets;

  const apply = useCallback(
    (next: TextRuleSet[]) => {
      if (!reflow || !base.current) return;
      Object.assign(reflow, applyRulesToBook(base.current, activeRules(next)));
      setVersion((value) => value + 1);
    },
    [reflow],
  );

  useEffect(() => {
    if (!reflow) return;
    let live = true;
    listRuleSets()
      .then((all) => {
        if (!live) return;
        const mine = setsForBook(all, bookId, reflow.language);
        setSets(mine);
        setLoaded(true);
        if (activeRules(mine).length) apply(mine);
      })
      .catch(() => {
        if (live) setLoaded(true);
      });
    return () => {
      live = false;
    };
  }, [reflow, bookId, apply]);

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

  return { base: base.current, sets, version, loaded, save, remove, changeBase };
}
