import { allEntries, changeEntry, loadFile, type LibraryEntry } from "../library/store.ts";
import {
  afterAnswer,
  booksElsewhere,
  changesOf,
  newAccount,
  withoutSent,
  withShelf,
  type Account,
} from "./account.ts";
import { errorCode, SyncError, type SyncApi } from "./api.ts";
import { withPlaceOf, type SyncedBook } from "./book.ts";
import { markOf } from "./mark.ts";
import {
  endAccount,
  endedEmail,
  forgetCodeRequest,
  loadAccount,
  loadCodeRequest,
  saveAccount,
  saveCodeRequest,
  startAccount,
} from "./storage.ts";

export type SyncProblem = "offline" | "full" | "failed";

export type SyncView =
  | { stage: "loading" }
  | { stage: "out"; sentTo: string | null; ended: string | null }
  | {
      stage: "on";
      email: string;
      syncedAt: number | null;
      busy: boolean;
      problem: SyncProblem | null;
      elsewhere: SyncedBook[];
    };

const BOOKS_AT_ONCE = 200;
const BETWEEN_RUNS_MS = 20_000;
const FRESH_MS = 5_000;

function inBatches(books: SyncedBook[]): SyncedBook[][] {
  const batches = [books.slice(0, BOOKS_AT_ONCE)];
  for (let from = BOOKS_AT_ONCE; from < books.length; from += BOOKS_AT_ONCE)
    batches.push(books.slice(from, from + BOOKS_AT_ONCE));
  return batches;
}

const acrossTabs = <T>(task: () => Promise<T>): Promise<T> =>
  navigator.locks ? navigator.locks.request("pageturn-sync", task) : task();

const problemOf = (error: unknown): SyncProblem => {
  const code = errorCode(error);
  if (code === "too-many-books") return "full";
  return code === "offline" ? "offline" : "failed";
};

async function markOfStored(id: string, markKey: string) {
  const file = await loadFile(id);
  return file && markOf(file, markKey);
}

async function withMarks(account: Account, entries: LibraryEntry[]): Promise<Account> {
  const marks = { ...account.marks };
  for (const { id, removedAt } of entries) {
    if (marks[id] || removedAt !== undefined) continue;
    const mark = await markOfStored(id, account.markKey).catch(() => undefined);
    if (mark) marks[id] = mark;
  }
  return { ...account, marks };
}

export function syncClient(api: SyncApi, onEntries: () => void) {
  const listeners = new Set<() => void>();
  let view: SyncView = { stage: "loading" };
  let queue: Promise<unknown> = Promise.resolve();
  let waiting: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let startedAt = -Infinity;
  let answeredAt = -Infinity;
  let clockReadFor: string | null = null;

  const show = (next: SyncView) => {
    view = next;
    listeners.forEach((listener) => listener());
  };

  const showAccount = (account: Account, busy: boolean, problem: SyncProblem | null) =>
    show({
      stage: "on",
      email: account.email,
      syncedAt: account.syncedAt,
      busy,
      problem,
      elsewhere: booksElsewhere(account),
    });

  const showSignedOut = async () =>
    show({
      stage: "out",
      sentTo: (await loadCodeRequest(Date.now()))?.email ?? null,
      ended: (await endedEmail()) ?? null,
    });

  const inTurn = <T>(task: () => Promise<T>): Promise<T> => {
    const turn = queue.then(() => acrossTabs(task));
    queue = turn.catch(() => undefined);
    return turn;
  };

  async function takePlaces({ marks, books, clock }: Account, entries: LibraryEntry[]) {
    let taken = false;
    for (const { id } of entries) {
      const book = books[marks[id] ?? ""];
      if (!book) continue;
      await changeEntry(id, (entry) => {
        const next = withPlaceOf(entry, book, clock);
        taken ||= next !== null;
        return next ?? entry;
      });
    }
    if (taken) onEntries();
  }

  async function showResult(account: Account, problem: SyncProblem | null) {
    const stored = await loadAccount();
    if (!stored) return showSignedOut();
    showAccount(stored, false, stored.token === account.token ? problem : null);
  }

  async function exchange() {
    clearTimeout(timer);
    timer = undefined;
    const stored = await loadAccount();
    if (!stored) return showSignedOut();
    startedAt = Date.now();
    let account = stored;
    const problem = view.stage === "on" ? view.problem : null;
    showAccount(account, true, problem);
    const send = async (books: SyncedBook[]) => {
      const sentAt = Date.now();
      const answer = await api.sync(account.token, account.cursor, books);
      account = afterAnswer(account, answer, Math.round((sentAt + Date.now()) / 2));
      await saveAccount(account);
    };
    try {
      const entries = await allEntries();
      account = withShelf(await withMarks(account, entries), entries, Date.now());
      await saveAccount(account);
      await takePlaces(account, entries);
      if (clockReadFor !== account.token) await send([]);
      clockReadFor = account.token;
      const known = account.books;
      for (const batch of inBatches(changesOf(account, entries))) await send(batch);
      account = { ...account, removals: withoutSent(account.removals, known) };
      await saveAccount(account);
      await takePlaces(account, entries);
      answeredAt = Date.now();
      await showResult(account, null);
    } catch (error) {
      if (errorCode(error) === "signed-out") {
        await endAccount(account.token, account.email);
        return showResult(account, null);
      }
      await showResult(account, problemOf(error));
    }
  }

  const run = () =>
    (waiting ??= inTurn(() => {
      waiting = null;
      return exchange();
    }).catch(() => {
      if (view.stage === "loading") show({ stage: "out", sentTo: null, ended: null });
    }));

  const catchUp = () => (Date.now() - answeredAt < FRESH_MS ? Promise.resolve() : run());

  const signedIn = async () => {
    const account = await loadAccount();
    if (!account) throw new SyncError("signed-out");
    return account;
  };

  return {
    snapshot: () => view,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    run,
    start() {
      const onOnline = () => void run();
      const onVisibility = () => {
        if (document.visibilityState !== "hidden") void catchUp();
        else if (timer !== undefined) void run();
      };
      window.addEventListener("online", onOnline);
      document.addEventListener("visibilitychange", onVisibility);
      void run();
      return () => {
        clearTimeout(timer);
        window.removeEventListener("online", onOnline);
        document.removeEventListener("visibilitychange", onVisibility);
      };
    },
    catchUp,
    changed() {
      if (view.stage !== "on") return;
      if (document.visibilityState === "hidden") return void run();
      timer ??= setTimeout(() => void run(), Math.max(0, startedAt + BETWEEN_RUNS_MS - Date.now()));
    },
    async sendCode(email: string, language: string) {
      const { request } = await api.requestCode(email, language);
      await saveCodeRequest({ request, email, sentAt: Date.now() });
      await showSignedOut();
    },
    async forgetCode() {
      await forgetCodeRequest();
      await showSignedOut();
    },
    async confirm(code: string) {
      const asked = await loadCodeRequest(Date.now());
      if (!asked) throw new SyncError("code-expired");
      const account = newAccount(await api.confirmCode(asked.request, code));
      await startAccount(account);
      showAccount(account, true, null);
      await run();
    },
    async signOut() {
      const { token } = await signedIn();
      await endAccount(token);
      await showSignedOut();
      await api.signOut(token).catch(() => undefined);
    },
    async deleteAccount() {
      const { token } = await signedIn();
      await api.deleteAccount(token);
      await endAccount(token);
      await showSignedOut();
    },
    accountData: async () => api.accountData((await signedIn()).token),
    async forget(mark: string) {
      await inTurn(async () => {
        const account = await loadAccount();
        if (!account) return;
        const next = { ...account, removals: { ...account.removals, [mark]: Date.now() } };
        await saveAccount(next);
        showAccount(next, true, null);
      });
      await run();
    },
  };
}

export type SyncClient = ReturnType<typeof syncClient>;
