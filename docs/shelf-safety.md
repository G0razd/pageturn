# Removing a book, keeping it and keeping the reader's place

## Removing a book

The bin on a shelf cover hides the book at once and deletes it `UNDO_MS` (8 seconds) later.

- `library/store.ts#markRemoved` stamps the entry with `removedAt`. `listBooks` leaves such entries out and `loadFile`
  returns nothing for them, so a `#/read/<id>` address answers "missing" as after a real delete.
- `library/useRemovedBooks.ts` (used in `App.tsx`, so it outlives the library view) removes the books;
  `ui/useUndoList.ts` holds them with one timer each. `ui/UndoNotice.tsx` shows "Removed …" with Undo at the bottom of
  the library; the time stands still while the notice is pointed at or focused, and starts again after.
- `purgeRemoved` deletes the file first and the entry second, and only while the entry still carries the mark of that
  removal: a deletion cut short is finished later, and a book that was brought back, or removed again in another tab,
  is left alone. When the browser has no room to write the mark, the book is deleted without one when the time is up.
- Opening the same file, or the link the book came from, also brings the book back with its place (`bringBack` at the
  start of `openFile` and `openRemote`).
- When the page is closed before the time is up, the book stays hidden and `purgeExpired` deletes it at the next start of
  the app, and once more `UNDO_MS` later. There is no `pagehide` handler: Chromium drops the deletion of a closing page.

## When a book cannot be kept

`library/store.ts#saveBook` never throws. It returns the entry, with the place the reader already had, and `kept`.

- A file that is already stored, byte for byte, is not written again, so a known book needs no new room and opens at its saved place even
  when every write fails.
- `kept` is false when the book is not on the shelf with its file afterwards: a new book that did not fit, a removed one
  that could not be brought back, or one whose file is gone. When only the shelf entry did not fit, the new file is deleted.
- When the shelf cannot be read, nothing is written, so a saved place is never replaced by an empty one.
- `App.tsx` then keeps the file in memory (`unsaved`) until the page is closed or reloaded, and shows `app.notKept` over
  the book until the reader closes it, also when the book is opened again from the browser history.
- When a stored book opens but its reading place is refused, `app.placeNotKept` is shown once for that opening. Later
  refusals stay silent, and each move tries again. Tests: `test/fullStorage.test.tsx`.

## Safari deletes what a website stored

WebKit deletes all storage that scripts wrote, IndexedDB and `localStorage` included, after seven days of Safari use
without a tap, click or key press on the site ([2020 announcement](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)).
Home Screen apps are exempt, and their storage is separate from Safari's
([policy](https://webkit.org/tracking-prevention/)). WebKit does not say whether an app in the Mac Dock is exempt.

`library/safari.ts#forgettingSafari` recognises Safari outside an installed app by its exact user agent, so any other browser
on an iPhone, which adds its own name, gets null; Brave does not add one and is told apart by `navigator.brave`. An iPad
calls itself a Mac and is recognised by its touch points. `library/SafariNotice.tsx` shows one notice above a library with a
book: on a phone or tablet it says to add Pageturn to the Home Screen, on a Mac to keep the book files. Closing it is
remembered in `localStorage` (`pageturn-safari-notice-closed`).

## Where a book opens

`library/startPlace.ts#startPlace` picks the page from the saved place and the asked one (`at=` in a link, or the page
turned to in the hero's sample book).

| Saved place         | Asked place       | Opens at  | Offered   |
| ------------------- | ----------------- | --------- | --------- |
| none, or the start  | any               | the asked | nothing   |
| further in the book | none, or the same | the saved | nothing   |
| further in the book | a different one   | the saved | the asked |

A place whose `fraction` is 0 counts as the start: scroll view saves a little progress for a book nobody moved in.

The offer is a plugin (`reader/PlaceOffer.tsx`) that `App.tsx` adds for that one opening. Its button goes to the asked
page and then turns into the way back to the page the reader left. It stays until it is closed. The saved place changes only when the reader moves.

`turnedPlace` makes the hero ask for a place only when the visitor turned a page of the sample. Two places are the same
when they round to the same thousandth of a chapter, the precision of `at=`.

Tests: `test/{startPlace,libraryStore,safari}.test.ts`,
`test/{useRemovedBooks,placeOffer,fullStorage,safariNotice}.test.tsx`.
