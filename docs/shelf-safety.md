# Removing a book and keeping the reader's place

## Removing a book

The bin on a shelf cover hides the book at once and deletes it `UNDO_MS` (8 seconds) later.

- `library/store.ts#markRemoved` stamps the entry with `removedAt`. `listBooks` leaves such entries out and `loadFile`
  returns nothing for them, so a `#/read/<id>` address answers "missing" as after a real delete.
- `library/useRemovedBooks.ts` (used in `App.tsx`, so it outlives the library view) holds the removed books and one
  timer each. `library/RemovedNotice.tsx` shows "Removed …" with Undo at the bottom of the library.
- `purgeRemoved` deletes the file first and the entry second, and only while the entry is still marked: a deletion cut
  short is finished later, and a book that was brought back is never deleted. Opening the same file again also brings
  the book back, with its place.
- When the page is closed before the time is up, the book stays hidden and `purgeExpired` deletes it at the next start of
  the app, and once more `UNDO_MS` later. There is no `pagehide` handler: Chromium drops the deletion of a closing page.

## Where a book opens

`library/startPlace.ts#startPlace` picks the page from the saved place and the asked one (`at=` in a link, or the page
turned to in the hero's sample book).

| Saved place         | Asked place       | Opens at  | Offered   |
| ------------------- | ----------------- | --------- | --------- |
| none, or the start  | any               | the asked | nothing   |
| further in the book | none, or the same | the saved | nothing   |
| further in the book | a different one   | the saved | the asked |

The offer is a plugin (`reader/PlaceOffer.tsx`) that `App.tsx` adds for that one opening. Its button goes to the asked
page and then turns into the way back. The saved place changes only when the reader moves.

`turnedPlace` makes the hero ask for a place only when the visitor turned a page of the sample. Two places are the same
when they round to the same thousandth of a chapter, the precision of `at=`.

Tests: `test/{startPlace,libraryStore}.test.ts`, `test/{useRemovedBooks,placeOffer}.test.tsx`.
