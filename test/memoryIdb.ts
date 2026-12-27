type Records = Map<string, unknown>;
type Run = (mode: string, use: (store: unknown) => unknown) => Promise<unknown>;
type Store = Run & { database: string; records: Records };

export const databases = new Map<string, Records>();

export const during = {
  fileDeletion: async (): Promise<unknown> => undefined,
  fileWrite: (): void => undefined,
};

export const fullDatabases = new Set<string>();

export const unreadableDatabases = new Set<string>();

export const fileWrites: string[] = [];

export function emptyDatabases() {
  during.fileDeletion = async () => undefined;
  during.fileWrite = () => undefined;
  fullDatabases.clear();
  unreadableDatabases.clear();
  fileWrites.length = 0;
  for (const records of databases.values()) records.clear();
}

function write({ database, records }: Pick<Store, "database" | "records">, id: string, value: unknown) {
  if (database === "pageturn-files") fileWrites.push(id);
  if (fullDatabases.has(database)) throw new DOMException("no room", "QuotaExceededError");
  records.set(id, value);
  if (database === "pageturn-files") during.fileWrite();
}

function createStore(database: string): Store {
  const records: Records = new Map();
  databases.set(database, records);
  const run: Run = async (_mode, use) => {
    let request: { result: unknown; onsuccess?: () => void } | undefined;
    await use({
      get: (id: string) => (request = { result: records.get(id) }),
      put: (value: unknown, id: string) => write({ database, records }, id, value),
      delete: (id: string) => records.delete(id),
    });
    request?.onsuccess?.();
  };
  return Object.assign(run, { database, records });
}

export const memoryIdb = {
  createStore,
  promisifyRequest: () => undefined,
  get: async (id: string, { database, records }: Store) => {
    if (unreadableDatabases.has(database)) throw new DOMException("unreadable", "UnknownError");
    return records.get(id);
  },
  set: async (id: string, value: unknown, store: Store) => write(store, id, value),
  values: async (store: Store) => [...store.records.values()],
  del: async (id: string, store: Store) => {
    store.records.delete(id);
    await during.fileDeletion();
  },
};
