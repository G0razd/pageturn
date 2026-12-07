# Reader

`Reader.tsx` holds the chrome (top bar, bottom progress slider, TOC/search drawers, settings popover) and one of
four views. They all implement `ViewHandle` (`navigate`, `next`, `prev`, `seek`) and report a `ViewPosition`.

| Book kind | Book view                                | Scroll view        |
| --------- | ---------------------------------------- | ------------------ |
| reflow    | `ReflowBookView` (paginated, `FlipBook`) | `ReflowScrollView` |
| paged     | `PagedBookView` (canvases, `FlipBook`)   | `PagedScrollView`  |

The **location** saved per book is `{ unit, progress }`. Switching views or re-paginating (resize, font size)
keeps it.

## FlipBook (`FlipBook.tsx`)

The same StPageFlip viewer as vymenne-listy's `FlipBook`, generalised to a `PageSource`: page count, fixed page
size, `fill(index, element)` / `clear`. Pages are filled lazily (3 behind, 6 ahead) and emptied once more than
14 pages away (1 / 2 / 6 in Light mode, see Performance). Spread versus single page: the stage is two pages wide in a spread and one page wide otherwise,
and page-flip switches to portrait when the stage is narrower than two pages.

Page turn style (`PageTurn`): Flip (700 ms with shadows and corner curls), Slide (240 ms, no shadow, no corners)
and None (40 ms). They are page-flip options changed on the live instance (`getSettings()`), so FlipBook stays the
one shared viewer and switching style keeps the page. Slide is a fast flip, not a CSS translate.

## Pagination (`paginator.ts`, `layout.ts`)

`pageGeometry(width, height, options)` picks the page size from the free area. Options (all from settings):
`marginX`, `marginY` (page padding, px), `pageWidth` (max page width in px; 1200 means "fill") and `spreadMode`.
Without options it keeps the old automatic values (a phone screen, under 600 px, is always one full page).

- Spread (`isSpread`): `auto` when the area is at least 900 px wide and wider than 1.15 × its height; `single`
  never; `double` from 640 px up. Never on a phone.
- Below "fill" the page is `min(0.7 × height, pageWidth, slot)` wide, height capped at 1100 px. At "fill" the
  page takes its whole slot (half the width in a spread) and the height cap is gone.
- `pdfPageSize` (PDF and DjVu) takes `pageWidth` and `spreadMode` too. `scrollColumnWidth` (CSS max width, "none" at 70 em) and
  `pdfScrollWidth` (23 px per em) turn the scroll-view column width into sizes.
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

Saved in `localStorage` (`pageturn-settings`), grouped in `SettingsPanel` (scrolls on phones):

| Group  | Settings                                                                                                                                       |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Theme  | Paper, Sepia, Night, Black (OLED, `#000` with soft grey text), Contrast (black on white)                                                       |
| Text   | font (serif, sans, Book = Literata, dyslexia stack, mono, Publisher), size, line height, paragraph spacing, word spacing, justify, hyphenation |
| Page   | side margins 8-80 px, top/bottom margins 8-96 px, page width (book view), pages shown auto/one/two, column width 30 em-full (scroll view)      |
| Motion | page turn flip/slide/none (book view), performance auto/smooth/light                                                                           |

Publisher sets `--pt-font: inherit`, so the book's own CSS fonts apply (the page falls back to the display font).
`typographyKey` joins everything that changes the layout (font, size, line height, justify, hyphenation,
paragraph and word spacing, margins, page width, spread mode); a change re-paginates the book view after a 220 ms
debounce so dragging a slider paginates once. Theme, page turn, performance and column width do not re-paginate.
Margins also pad the scroll column (`--pt-margin-x/y`); column width is `--pt-column`.

## Focus and fullscreen

The Focus button (and the `F` key) hides the top and bottom bars (`.focus`, `.bars-hidden`) and the stage takes
the whole viewport, so both book views re-measure. The bars return on a tap in the middle third of the stage
(`isMiddleThird`), on mouse move to the top or bottom 48 px (`revealOnPointer`, released beyond 140 px) and on
`Esc` (which first closes an open panel). They stay while the settings popover is open. The Fullscreen button
uses the Fullscreen API and is hidden where `document.fullscreenEnabled` is false (iOS Safari).

## Copy (`copyText.ts`)

Copying a selection anywhere in the reader puts only plain text on the clipboard (`copyAsPlainText` on the root
`onCopy`): no theme colours, fonts or HTML. `plainCopyText` drops soft hyphens and zero-width characters, turns
non-breaking and other odd spaces into one space, trims each line and keeps at most one blank line between
paragraphs. Inputs and text areas keep the browser's own copy. Tests: `test/copyText.test.ts`.

## Performance (`src/perf/`)

Setting: Auto / Smooth / Light. `isLight(setting, device)` is true for Light, or for Auto on a slow device.
Light mode (class `perf-light` on `.pt-reader`):

- page turn Flip becomes Slide (`effectiveTurn`); no page shadows, gradients, backdrop blur or entry animations;
- FlipBook window 1 behind / 2 ahead / keep 6 (Smooth: 3 / 6 / 14), `flipWindow`;
- PDF pixel ratio 1 (Smooth: `min(2.5, devicePixelRatio × 1.5)`), `pdfPixelRatio`;
- pagination yields to the event loop after every chapter (Smooth: every 4th), `paginationYieldEvery`.

Detection (`policy.ts`, pure; `device.ts` reads the browser; `usePerformance.ts` runs it):

1. `classifyDevice`: slow when `saveData` or `prefers-reduced-motion` is set, `hardwareConcurrency <= 4`, or
   `deviceMemory <= 4` (when present).
2. If that says fast, a probe measures `requestAnimationFrame` deltas for about 500 ms after the reader mounts
   (once per page load, only in Auto). `classifyFrames` says slow when the median delta is over 24 ms or at
   least 30% of frames took over 34 ms; it ignores runs under 6 frames.

Other speed-ups: heading positions are read in one batch per chapter (`Paginator`), `ReflowScrollView` chapters
use `content-visibility: auto` (a jump to an anchor or search hit scrolls to the chapter first so it is laid out
before measuring), resize is debounced 180 ms (`useElementSize`), and FlipBook empties pages beyond the keep range.

Tests: `test/{layout,settings,settingsImmersive,perf}.test.ts`.
