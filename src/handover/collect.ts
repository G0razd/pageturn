import { listBooks, loadFile } from "../library/store.ts";
import { listRuleSets } from "../textRules/store.ts";
import type { PackContents } from "./pack.ts";
import { readSettings } from "./settings.ts";

export async function collectLibrary(): Promise<PackContents> {
  const contents: PackContents = {
    books: [],
    missing: [],
    settings: readSettings(localStorage),
    ruleSets: await listRuleSets().catch(() => []),
  };
  for (const entry of await listBooks()) {
    const file = await loadFile(entry.id).catch(() => undefined);
    if (file) contents.books.push({ entry, file });
    else contents.missing.push(entry.title || entry.name);
  }
  return contents;
}
