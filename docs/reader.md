# Reader

`Reader.tsx` holds the chrome (top bar, bottom progress slider, TOC/search drawers, settings popover) and one of
four views. They all implement `ViewHandle` (`navigate`, `next`, `prev`, `seek`) and report a `ViewPosition`.

| Book kind | Book view                                | Scroll view        |
| --------- | ---------------------------------------- | ------------------ |
| reflow    | `ReflowBookView` (paginated, `FlipBook`) | `ReflowScrollView` |
| pdf       | `PdfBookView` (canvases, `FlipBook`)     | `PdfScrollView`    |

The **location** saved per book is `{ unit, progress }`. Switching views or re-paginating (resize, font size)
keeps it.

## FlipBook (`FlipBook.tsx`)

The same StPageFlip viewer as vymenne-listy's `FlipBook`, generalised to a `PageSource`: page count, fixed page
size, `fill(index, element)` / `clear`. Pages are filled lazily (3 behind, 6 ahead) and emptied once more than
14 pages away. Spread versus single page: the stage is two pages wide in a spread and one page wide otherwise,
and page-flip switches to portrait when the stage is narrower than two pages.

## Pagination (`paginator.ts`, `layout.ts`)

`pageGeometry` picks the page size from the free area. It fills a phone screen (under 600 px). It uses a spread
when the area is at least 900 px wide and wider than 1.15 × its height, and one page otherwise.
Each chapter is laid out in a hidden `.pt-measure` box as CSS columns (`column-width` = content width, fixed
height). The column count gives its page count, after fonts and images have settled. `PageMap` turns
`(unit, page)` into a global page index, with the cover at index 0 and an end page last. A page renders a clone of
the chapter's columns shifted by `page × (width + gap)`.
Anchors and search hits find their page by measuring the element or `Range` in the measure box (`columnAt`).
Running heads come from the last heading on or before the page.

## Search

`search.ts` folds text (lowercase, strips diacritics, collapses whitespace) and keeps a map back to source
offsets. Hits carry the source `start`/`end`. The match is highlighted with the CSS Custom Highlight API
(`::highlight(pt-search)`); browsers without it still navigate to the match.
**Open:** PDF hits jump to the page but are not highlighted (no text layer yet).

## Settings (`settings.ts`)

Theme (paper/sepia/night), font, size, line height, justify and view mode, saved in `localStorage`
(`pageturn-settings`). Typography changes re-paginate the book view.
