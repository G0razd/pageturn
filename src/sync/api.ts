import type { SignedIn, SyncAnswer } from "./account.ts";
import type { SyncedBook } from "./book.ts";

const ERROR_CODES = [
  "bad-request",
  "too-many-requests",
  "too-many-books",
  "wrong-code",
  "code-expired",
  "mail-not-sent",
  "signed-out",
  "offline",
] as const;

export type SyncErrorCode = (typeof ERROR_CODES)[number] | "failed";

export class SyncError extends Error {
  readonly code: SyncErrorCode;

  constructor(code: SyncErrorCode) {
    super(code);
    this.code = code;
  }
}

export const errorCode = (error: unknown): SyncErrorCode =>
  error instanceof SyncError ? error.code : "failed";

const LONGEST_WAIT_MS = 15_000;
const KEEPALIVE_LETTERS = 15_000;

interface Call {
  method?: "GET" | "POST" | "DELETE";
  token?: string;
  body?: object;
}

const readCode = (answer: unknown): SyncErrorCode => {
  const sent = (answer as { error?: unknown } | undefined)?.error;
  return ERROR_CODES.find((code) => code === sent) ?? "failed";
};

export function syncApi(url: string) {
  async function call<T>(path: string, { method = "POST", token, body }: Call): Promise<T> {
    const waiting = new AbortController();
    const timer = setTimeout(() => waiting.abort(), LONGEST_WAIT_MS);
    const text = body && JSON.stringify(body);
    try {
      const response = await fetch(`${url}/v1/${path}`, {
        method,
        body: text,
        headers: {
          ...(text && { "Content-Type": "application/json" }),
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        keepalive: text !== undefined && text.length < KEEPALIVE_LETTERS,
        signal: waiting.signal,
      }).catch(() => {
        throw new SyncError("offline");
      });
      const answer: unknown = await response.json().catch(() => undefined);
      if (!response.ok) throw new SyncError(readCode(answer));
      if (answer === undefined) throw new SyncError("failed");
      return answer as T;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    requestCode: (email: string, language: string) =>
      call<{ request: string }>("sign-in", { body: { email, language, isOldEnough: true } }),
    confirmCode: (request: string, code: string) =>
      call<SignedIn>("sign-in/confirm", { body: { request, code } }),
    sync: (token: string, since: number, books: SyncedBook[]) =>
      call<SyncAnswer>("sync", { token, body: { since, books } }),
    accountData: (token: string) => call<object>("account", { method: "GET", token }),
    deleteAccount: (token: string) => call<object>("account", { method: "DELETE", token }),
    signOut: (token: string) => call<object>("sign-out", { token }),
  };
}

export type SyncApi = ReturnType<typeof syncApi>;
