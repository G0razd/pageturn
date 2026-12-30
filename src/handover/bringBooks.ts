import { bringBook, listBooks } from "../library/store.ts";
import { listRuleSets, saveRuleSet } from "../textRules/store.ts";
import { readPack } from "./pack.ts";
import { writeSettings } from "./settings.ts";

export interface Brought {
  brought: number;
  behind: string[];
  settingsChanged: boolean;
}

export async function bringBooks(
  pack: Blob,
  onProgress: (done: number, total: number) => void,
): Promise<Brought> {
  const { books, missing, settings, ruleSets } = await readPack(pack);
  const firstUse = (await listBooks()).length === 0;
  const behind = [...missing];
  let brought = 0;
  onProgress(0, books.length);
  for (const [index, { entry, file }] of books.entries()) {
    if (await bringBook(entry, file)) brought++;
    else behind.push(entry.title || entry.name);
    onProgress(index + 1, books.length);
  }
  const known = new Set((await listRuleSets().catch(() => [])).map(({ id }) => id));
  for (const ruleSet of ruleSets)
    if (!known.has(ruleSet.id)) await saveRuleSet(ruleSet).catch(() => undefined);
  if (firstUse) writeSettings(localStorage, settings);
  return { brought, behind, settingsChanged: firstUse && Object.keys(settings).length > 0 };
}
