import { createStore, del, set, values } from "idb-keyval";
import type { TextRuleSet } from "./rules.ts";

const sets = createStore("pageturn-text-rules", "sets");

export const listRuleSets = () => values<TextRuleSet>(sets);

export const saveRuleSet = (ruleSet: TextRuleSet) => set(ruleSet.id, ruleSet, sets);

export const deleteRuleSet = (id: string) => del(id, sets);
