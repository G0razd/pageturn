import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Book } from "../book/types.ts";
import { useUndoList } from "../ui/useUndoList.ts";
import {
  activeRules,
  applyRulesToBook,
  bookText,
  runsInLanguage,
  setsForBook,
  type BookText,
} from "./applyToBook.ts";
import { putBack, upsertRuleSet } from "./draft.ts";
import type { TextRuleSet } from "./rules.ts";
import { deleteRuleSet, listRuleSets, saveRuleSet } from "./store.ts";

export interface TextRulesState {
  base: BookText | null;
  sets: TextRuleSet[];
  unusedSets: TextRuleSet[];
  version: number;
  deleted: TextRuleSet[];
  save(set: TextRuleSet): Promise<boolean>;
  remove(set: TextRuleSet): Promise<boolean>;
  restore(set: TextRuleSet): Promise<boolean>;
  holdDeleted(id: string, held: boolean): void;
  changeBase(change: () => void): void;
}

export function useTextRules(book: Book, bookId: string | undefined): TextRulesState {
  const reflow = book.kind === "reflow" ? book : null;
  const base = useRef<BookText | null>(reflow ? bookText(reflow) : null);
  const [sets, setSets] = useState<TextRuleSet[]>([]);
  const [version, setVersion] = useState(0);
  const latestSets = useRef(sets);
  const order = useRef<string[]>([]);
  const stored = useRef(new Set<string>());
  const {
    items: deleted,
    add: offerUndo,
    forget: forgetUndo,
    hold: holdDeleted,
  } = useUndoList<TextRuleSet>();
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

  const show = useCallback((next: TextRuleSet[]) => {
    latestSets.current = next;
    order.current = [...new Set([...order.current, ...next.map(({ id }) => id)])];
    setSets(next);
  }, []);

  const update = useCallback(
    (next: TextRuleSet[]) => {
      show(next);
      apply(next);
    },
    [show, apply],
  );

  useEffect(() => {
    if (!reflow) return;
    let live = true;
    listRuleSets()
      .then((all) => {
        if (!live) return;
        for (const { id } of all) stored.current.add(id);
        const mine = setsForBook(latestSets.current.reduce(upsertRuleSet, all), bookId);
        order.current = [...all.map(({ id }) => id), ...order.current];
        show(mine);
        if (activeRules(running(mine)).length) apply(mine);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [reflow, bookId, show, apply, running]);

  useEffect(
    () => () => {
      if (reflow && base.current) Object.assign(reflow, base.current);
    },
    [reflow],
  );

  const store = useCallback(async (set: TextRuleSet) => {
    try {
      await saveRuleSet(set);
      stored.current.add(set.id);
      return true;
    } catch {
      return false;
    }
  }, []);

  const save = useCallback(
    (set: TextRuleSet) => {
      forgetUndo(set.id);
      update(upsertRuleSet(latestSets.current, set));
      return store(set);
    },
    [forgetUndo, update, store],
  );

  const restore = useCallback(
    (set: TextRuleSet) => {
      forgetUndo(set.id);
      update(putBack(latestSets.current, set, order.current));
      return store(set);
    },
    [forgetUndo, update, store],
  );

  const remove = useCallback(
    async (set: TextRuleSet) => {
      update(latestSets.current.filter(({ id }) => id !== set.id));
      offerUndo(set);
      try {
        await deleteRuleSet(set.id);
        stored.current.delete(set.id);
        return true;
      } catch {
        const savedAgain = latestSets.current.some(({ id }) => id === set.id);
        if (savedAgain || !stored.current.has(set.id)) return true;
        forgetUndo(set.id);
        update(putBack(latestSets.current, set, order.current));
        return false;
      }
    },
    [update, offerUndo, forgetUndo],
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

  return {
    base: base.current,
    sets: usedSets,
    unusedSets,
    version,
    deleted,
    save,
    remove,
    restore,
    holdDeleted,
    changeBase,
  };
}
