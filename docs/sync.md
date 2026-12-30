# Sync between devices

A reader signs in and finds the title and the place of their books on every device. The books themselves stay where
they are: a file never leaves the device. The code is off by default. It is built in only when `VITE_SYNC_URL` holds the
address of the accounts service (a separate private project); without it no part of `src/sync/parts.ts` is in the build
and the app makes no call. Turning it on for the live site needs the maintainer's yes.

## How it is put together

- `useSync.ts` is the only part `App.tsx` imports. It loads `parts.ts` (the client and the screens) when the address is
  set and the app is not embedded. `arrive` runs after a file is stored and `catchUp` before a stored book opens; both
  wait at most 2 seconds, so a slow network never keeps a book closed. `changed` runs after a place is saved.
- `client.ts` runs the exchange, one at a time and one tab at a time (`navigator.locks`): at once on start, on
  `online`, when a book arrives and when the app is hidden, and otherwise at most every 20 seconds.
- `account.ts`, `book.ts` and `merge.ts` hold the rules as pure functions. `mark.ts` names a file, `storage.ts` keeps
  the account in its own database (`pageturn-sync`), `api.ts` makes the calls.
- The screens: `SyncNote` and `ElsewhereShelf` in the library, `SyncPage` at `#/sync` (sign in, code, account).

## What is sent

The e-mail address at sign-in, and for each book on the shelf: title, author, file name, format, size, times and the
reading place. Never the file, the cover, the link it came from, highlights or settings.

A book is recognised by its mark, an HMAC-SHA256 of its size and content (of the first, middle and last megabyte when it
is over 3 MB) under a key of the account. The same file has the same mark on all devices of one reader and another mark
for another reader. The titles, file names and sizes are stored readable, so this alone does not hide that two readers
have the same book.

## The rules

- **The later place wins**, by `LibraryEntry.placedAt`: the time the reader last moved. Opening a book does not count as
  moving (`useSavedPlace` reports `moved`), so a look at the first page never beats a place read elsewhere. Nor does jumping to a place that came from another device or tab.
- **Removing a book never deletes it on another device.** The service forgets its title and place, and the book returns
  when it is opened again anywhere. A removal is not sent while Undo is still offered, and it carries the time the book was removed or last
  seen on the shelf, so a book read elsewhere since then stays.
- The first call after a start or a sign-in sends nothing. It reads the service's clock, and a device clock wrong by 2 minutes or
  more is corrected before any time is sent.
- When the service no longer knows the device (signed out elsewhere, account deleted), syncing stops, the books stay and
  the library says so.
- Signing out and deleting the account leave the shelf as it is. An account deletion that fails keeps the account.

## Privacy page and terms

`privacy/`, `terms/`, `cs/ochrana-soukromi/` and `cs/podminky/` are built only when `VITE_SYNC_URL` is set. The build then
also needs `VITE_OPERATOR_NAME` (who runs Pageturn, with the company number and address if it is a business) and
`VITE_OPERATOR_EMAIL`, and stops without them (`features/operator.ts`). The footer and the sign-in form link to them; Czech
and Slovak readers get the Czech pages. Whoever changes what is sent or stored changes both languages in the same pull
request, and the version date on the page.

## Trying it

Run the accounts service locally, then
`VITE_SYNC_URL=<its address> VITE_OPERATOR_NAME=Test VITE_OPERATOR_EMAIL=test@example.com corepack pnpm dev`. Use two browser profiles as two
devices, and only addresses at `example.com`.
