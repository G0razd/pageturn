import { syncApi } from "./api.ts";
import { syncClient } from "./client.ts";

export { ElsewhereShelf } from "./ElsewhereShelf.tsx";
export { SyncNote } from "./SyncNote.tsx";
export { SyncPage } from "./SyncPage.tsx";

export const createClient = (url: string, onEntries: () => void) => syncClient(syncApi(url), onEntries);
