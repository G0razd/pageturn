import { createStore, del, get, promisifyRequest, set } from "idb-keyval";
import type { Account } from "./account.ts";

export interface CodeRequest {
  request: string;
  email: string;
  sentAt: number;
}

const ACCOUNT = "account";
const CODE = "code";
const ENDED = "ended";

const CODE_WORKS_MS = 10 * 60_000;

const state = createStore("pageturn-sync", "state");

export const loadAccount = () => get<Account>(ACCOUNT, state);

const whileSignedIn = (token: string, write: (store: IDBObjectStore) => void) =>
  state("readwrite", (store) => {
    const request = store.get(ACCOUNT) as IDBRequest<Account | undefined>;
    request.onsuccess = () => {
      if (request.result?.token === token) write(store);
    };
    return promisifyRequest(store.transaction);
  });

export const saveAccount = (account: Account) =>
  whileSignedIn(account.token, (store) => store.put(account, ACCOUNT));

export async function startAccount(account: Account) {
  await set(ACCOUNT, account, state);
  await del(CODE, state);
  await del(ENDED, state);
}

export const endAccount = (token: string, emailToAskAgain?: string) =>
  whileSignedIn(token, (store) => {
    if (emailToAskAgain) store.put(emailToAskAgain, ENDED);
    store.delete(ACCOUNT);
  });

export const endedEmail = () => get<string>(ENDED, state);

export const saveCodeRequest = (request: CodeRequest) => set(CODE, request, state);

export const forgetCodeRequest = () => del(CODE, state);

export async function loadCodeRequest(now: number) {
  const request = await get<CodeRequest>(CODE, state);
  return request && Math.abs(now - request.sentAt) < CODE_WORKS_MS ? request : undefined;
}
