# Reader

`Reader.tsx` holds the chrome (top bar, bottom progress slider, TOC/search drawers, settings popover) and one of
four views. They all implement `ViewHandle` (`navigate`, `next`, `prev`, `seek`) and report a `ViewPosition`.

| Book kind | Book view                                | Scroll view        |
| --------- | ---------------------------------------- | ------------------ |
| reflow    | `ReflowBookView` (paginated, `FlipBook`) | `ReflowScrollView` |
| paged     | `PagedBookView` (canvases, `FlipBook`)   | `PagedScrollView`  |

The **location** saved per book is `{ unit, progress }`. Switching views or re-paginating (resize, font size)
keeps it. `positionSaver.ts` writes it 600 ms after a turn, and
at once when the page is hidden or the reader closes.
Every view tells `onPosition` whether the reader moved or only the layout did. `useSavedPlace.ts` saves the place the
book was opened at, once, and after that only moves of the reader: a new window size, a font or a chapter that is drawn
late never saves. In book view the first page of a new layout is not a move (`FlipBook.tsx`); in the scroll views
`scrollMoves.ts` decides, because the browser sends the same scroll event for both. A scroll that comes with a new
height or width of the text, or that stays where the layout put it, is not the reader. 120 ms after the reader stops, the
place is measured again, because a chapter reached by a jump gets its real height only then.
The same hook asks for a newer place when the tab comes back to the front (see app.md, Library) and goes there.
Tests: `test/{scrollMoves,savedPlace,reflowScrollPlace,pagedScrollPlace,flipReader,positionSaver}.test.*`.
With two pages shown the place may be on the right one: it stays while its page is on the shown spread (`heldPage`),
so a new layout never moves it to the left page, and a jump saves the place it went to. The title, the page
number and the current chapter in the contents follow the place.
Tests: `test/{layout,spreads,bookEngine}.test.ts`.

**Jumps in scroll view** (`holdPlace.ts`): a chapter that was never drawn has an estimated height of 2400 px, so every
jump (saved place, contents, link, search hit) first draws its chapter in full, then scrolls at once, without animation.
For 2 seconds, or until the reader touches, scrolls or types, it goes back to that place whenever a chapter changes size.
The browser's own scroll anchoring is off for that time: its correction looked like the reader scrolling, and the hold
let go too early. A chapter that is let go keeps its real height, so the text below the place does not jump. Until the
reader scrolls, the place that was asked for is the one reported, not the measured one.
The paragraph on the reading line (`readingPlace.ts`) is remembered after every scroll. When the text gets another size
or width (a setting, a turned phone), the view goes back to that paragraph.
Tests: `test/{holdPlace,readingPlace}.test.ts`.

**Keys** (`pageKeys.ts`, `test/pageKeys.test.ts`): the arrows, Page Up / Down and Space move one page in book view and
0.85 of a screen in scroll view (`screenScroll.ts`), in every kind of book. A press during the smooth scroll counts from
where that scroll ends. Text fields, setting sliders and anything that already handled the key (the settings tabs) keep
it, Space on a button or link presses that, and an open
drawer scrolls with Page Down and Space. On the page slider the same keys move by one page.

**Page slider** (`usePageSlider.ts`, `test/pageSlider.test.tsx`): the book moves when the slider is let go, not at every
step of a drag. Letting go is a pointer release, a key release or the browser's own `change` event, the only one a screen
reader may send. React's `onChange` runs on every step, so the hook listens to `change` itself. A cancelled touch or a
lost focus moves nothing, and the slider shows the real place again.

**Fields on touch screens**: one rule in `reader.css` under `(pointer: coarse)` keeps the text of every `input`, `select`
and `textarea` at 16 px or more, in the app and in the package, because an iPhone zooms the page into a smaller field.
Do not set field sizes for touch in a panel's own styles.

**Drawers** (`Drawer.tsx`, `useDrawerFocus.ts`, `test/drawerFocus.test.tsx`): an open drawer is a dialog named by its
title and takes the focus on its close button, unless its panel focuses its own field in an effect (Search). Closing it
gives the focus back to the button that opened it, or to the More button when it was opened from that menu, but only
when that button had the keyboard focus (`:focus-visible`): after a mouse click Space must turn the page, not press the
button again. One drawer that replaces another keeps the first one's button. A closed drawer is `inert`.

## 3D book (`FlipBook.tsx`, `bookEngine.ts`, `spreads.ts`, `curl.ts`, `curlTurn.ts`, `book3d.css`)

Our own engine, not a library (StPageFlip ran a `requestAnimationFrame` loop forever that rewrote the style of every
page each frame, and `destroy()` never stopped it, so every re-layout added another loop). `FlipBook` is a thin React
wrapper around `BookEngine`, which takes a `PageSource` (page count, page size, `fill(index, element)` / `clear`).

- **Spreads** (`spreads.ts`, pure, `test/spreads.test.ts`): the cover is alone on the right, then pairs `[odd, even]`;
  in single-page mode every page is its own spread. `flipRoles(from, to)` names the four pages of a turn: `stay`
  (keeps its place), `under` (uncovered), `front` (the leaf) and `back` (the leaf's other side). Jumps use the same
  roles, so a TOC jump is one turn.
- **Turn**: Web Animations on `transform` / `opacity` only, so they run on the compositor. The leaf turns
  `rotateY` around the spine with `backface-visibility: hidden`; its back face turns from ±180° to 0 at the same time.
  Shades fade on the leaf, the uncovered page and the page being covered. Slide is a short translate+fade, None
  swaps at once. A new turn while one runs finishes it at once and runs the next at half length (fast flipping).
- **Page turn styles** (setting `pageTurn`, resolved per turn by `effectiveTurn(turn, light, reducedMotion)` in
  `perf/policy.ts`, `test/perf.test.ts`): `auto` (default) is `curl` on a fast device, `slide` in Light mode, `none`
  under `prefers-reduced-motion`; `curl` and `book3d` become `slide` in Light mode; explicit choices are kept under
  reduced motion. A stored `"flip"` (before the curl) loads as `book3d` (`migrateSettings`, `test/settings.test.ts`).
  `FlipBook` reads the style through a ref, so a change applies to the next turn without rebuilding the book.
- **Curl** (`curl.ts` pure, `test/curl.test.ts`; `curlTurn.ts` writes the DOM): the page-flip curl inside the 3D book.
  Geometry runs in one model frame: spine at x 0, the turning leaf on [0, W], its outer corner resting at (W, 0 or H)
  (top or bottom half grabbed). The fold is the perpendicular bisector of the rest corner and the dragged corner; the
  leaf's own face is clipped (`clip-path: polygon`) to the spine side, its other face is the same polygon reflected
  over the fold (a `matrix()` transform, a rotation, so text is not mirrored), and fold shadows are linear gradients on
  each page's `.book3d-shade`. A backward turn uses the mirrored frame (`mirror`), so the left page curls from its own
  outer corner. The corner stays within W of the spine corner and within the diagonal of the other spine corner
  (`clampCorner`). On a single page the leaf's back is a blank paper sheet (`.book3d-curl-back`); a backward single
  turn starts at the spine (`curlStart`) so the previous page curls in from the left at once. Clicks and keys move the
  corner along a lifted arc (`arcCorner`), a drag sets it from the pointer, and release animates it to the end or back
  (`curlTravel` decides with `shouldCompleteDrag`). The corner peels on mouse hover over an outer page corner (the
  grab zone); a click there completes that peel, a drag continues it. Turns that involve a hard page (the cover) use
  the `book3d` rotation. The curl's `requestAnimationFrame` loop runs only while the corner animates and is cancelled
  when the turn settles or the book is destroyed; drags write styles from `pointermove`.
- **Click and drag**: click listeners sit on the `.book3d` host, not `.book3d-pages`, and pointer listeners on the whole `.pt-stage`, so a finger may start beside the page (the mouse may not): inside a peeled
  corner Chromium hit-tests the 3D-transformed pages to the plain `.book3d-enter` box, so a press there never reached
  the pages. A click on the right half turns forward, the left half back (on a single page the middle third
  is left for the focus-mode bars, and so it is for a touch on two pages in Focus; a click that turns is
  `preventDefault`ed so the stage does not also toggle them; `tapDirection`).
  Links, a text selection and a drag never turn on click. Touch drags anywhere, and
  the way the finger moves decides the direction (`dragDirection`); a mouse drags from the outer 18 % of the page. A drag scrubs the same animations (`currentTime`), and on release completes past 35 % or on a flick,
  else plays back. While the page is enlarged with two fingers (`zoom.ts`, `visualViewport.scale` above 1.05), a touch
  neither drags nor turns, and the host's `enlarged` class adds `pan-x` to `touch-action`, so one finger moves the
  enlarged page; the root then gets `overscroll-behavior-x: none`, or a drag past the left edge goes Back and closes the book. The mouse and links work as before.
- **Swipe during a redraw** (`useHeldSwipe.ts`): a redraw removes the pages, and the engine with them. This hook watches the stage
  too and takes only a swipe the engine could not finish: it turns when the new pages are drawn, once, and the last swipe wins.
  A sideways finger, and any finger down while the pages go, is captured by the stage (`holdFinger`), or the browser drops the rest of its events with the removed page. With
  page turn `none` nothing can be dragged, so the engine turns when the finger lifts (`swipeDirection`). In the dev server
  StrictMode draws the book twice and loses a held swipe; try it in a build. Tests: `test/{heldSwipe,bookEngine}.test.*`.
- **3D**: the book sits on a leather board with page-stack edges whose depth follows the pages read and left
  (`stackDepth`), a floor shadow, and tilts toward the mouse (`--tilt-x` / `--tilt-y`, updated once per frame only
  while the mouse moves; no idle loop). It enters with a short 3D swing. Light mode, reduced motion and phones
  (compact) drop the board, edges, floor and tilt.
- **Case colour** (`caseColor.ts`): the board takes the average colour of the cover picture (`averageColor`, a
  32 × 32 canvas sample taken once per book). `fitCaseColor` darkens a pale average and lifts a near-black one, so the
  case stands out from light and dark pages. It reaches the board as `PageSource.caseColor` → `--board`. Without a cover
  picture, or when it cannot be read, and for PDF and DjVu, the board keeps the brown of `book3d.css`. On the landing
  page the board is not pushed back in depth: Chromium painted it over the closed cover there.
- **Pages in the DOM**: only the current spread is mounted at once; neighbours are prefetched one by one after a turn
  lands (`prefetchOrder`, nearest ahead first, 3 behind / 6 ahead, 1 / 2 in Light mode) and evicted beyond 14
  (6). Inactive pages are `visibility: hidden` (their descendants too, `!important`, because a book's scoped CSS can
  expand `all: initial` to `visibility: visible`) in a `contain: strict` box, never `display: none`, so showing one costs
  a repaint, not a new column layout.

## Pagination (`paginator.ts`, `layout.ts`)

`pageGeometry(width, height, options)` picks the page size from the free area. Options (all from settings):
`marginX`, `marginY` (page padding, px), `pageWidth` (max page width in px; 1200 means "fill"), `spreadMode` and
`fontSize` (px). Without options it keeps the automatic values.

- **Spread** (`isSpread`): `auto` when the area is at least 900 px wide and wider than 1.15 × its height; `single`
  never; `double` from 640 px up; never under 600 px. An area under 480 px high and up to 960 px wide (a phone held sideways) is a
  spread from 640 px up. A spread whose lines would hold under 28 characters (`charsPerLine`) becomes one page.
- **Size**: below "fill" the page is `min(0.7 × height, pageWidth, slot)` wide, at least 420 px where the slot allows,
  height capped at 1100 px. The page takes its whole slot at "fill" and on a phone.
- **Automatic sizes** (`autoLayout.ts`): text size, margins, page width and column width are saved as `"auto"` until
  the reader sets them. `autoLayout(screen)` picks them for a phone, a phone held sideways, a tablet, a laptop or a wide
  screen, again after every resize; `shownSettings` / `resolveAuto` replace `"auto"` with the number shown. A number the
  reader set is in real pixels on every screen and is never replaced. Settings stored before this (`version` below 2) are
  converted once: the old defaults become `"auto"`, other margins keep the size an upright phone showed (× 0.65).
- **Margin limits** (`marginLimits`): a margin never leaves less than 28 characters on a line (or 75 % of the page,
  where that is less), nor takes more than a fifth of the height at each end. The saved number stays; the sliders end
  at the limit.
- **Phones** (`isPhoneStage`: under 600 px wide, or held sideways): `stageInset` gives the desk 0 or 6 px
  (24 px elsewhere, less where that would turn the window into a phone).
  Without 28 px above the text (`hasRunningHeads`) the running head and page number are left out.
- **Scroll view margins**: the side margins pad the column; the top and bottom one is a border of the scroller, so the
  text keeps clear of both bars all through the book.
- **Resizing** (`useLayoutSize`, `relayoutNeeded`): on a touch screen the browser's address bar sliding in and out
  (same width, up to 120 px of height) only scales the page (`--pt-fit`); anything else lays the book out again.
- **Other sizes**: `pdfPageSize` (PDF and DjVu) takes `pageWidth` and `spreadMode` too. `scrollColumnWidth` (CSS max
  width, "none" at 70 em) and `pdfScrollWidth` (23 px per em) turn the scroll-view column width into sizes.
- **Pages of different shapes** (`pageFit.ts`, `pageInBox.ts`, PDF and DjVu): the book view's page box has the shape of
  page 1. `fitPage` places a page of another shape whole and centred in that box, on white, and `renderPageInBox` gives
  the picture and the text layer that same size. A difference of up to 2 px is rounding and fills the box.
- **Scroll view of a PDF or DjVu** (`usePageAspects.ts`, `pageStrip.ts`): every page has the height of its own shape. The
  view opens with the shape of page 1 for all, reads the others in the background and lays out once more, at the same
  part of the same page, only when some differ. The current page is the one a third of the way down the screen, but
  after opening, a contents link or the slider it is the page asked for until the reader scrolls, so short pages do
  not move the saved place forward.
- **Wide boxes from the book**: no element is wider than the room its parent leaves (`max-width: stretch` on
  `.book-content`, with `100%` and the prefixed names for older browsers), in both views. The book's own `max-width`
  still wins, and table cells are left alone.
- **Wide floated pictures** (`widePictures.ts`, `useWidePictures.ts`): a floated picture that leaves under 8 em of its line for text
  (`crowdsText`) takes the whole line, centred at its own width, so the text goes on below it. A picture narrower than half of the
  room beside it stays (a drawn first letter), and so does one that fills its line. It stays a float, so a sentence it
  interrupts still fills its last line first. The book view does this in the measure box before it counts the pages and draws every page
  from that HTML (`Paginator.htmlOf`), so counts and places match; the scroll view does it again after a change of
  typography or width and when a picture loads.
- **Measuring**: each chapter is laid out in a hidden `.pt-measure` box as CSS columns (`column-width` = content
  width, fixed height), and the column count gives its page count after fonts and images have settled. `PageMap`
  turns `(unit, page)` into a global page index, with the cover at index 0 and an end page last. The counter (`pageLabel`) leaves both out of the total, and the end
  page keeps the last page's number. A page renders a
  clone of the chapter's columns shifted by `page × (width + gap)`. Anchors and search hits find their page by
  measuring the element or `Range` in the measure box (`columnAt`). Running heads: see below.
- **Running heads** (`book/runningHeads.ts`): `pageHead` puts the book title on the left page and the chapter on the
  right one; a single page shows the chapter. The chapter is the last heading on or before the page (`headOnPage`,
  carried through cut parts), else the unit's TOC label or title (`runningHeads`). Headings that name Project Gutenberg
  (its title line and licence, `isWrapperHeading`) are never shown: those pages have the author on the right, or the
  title when there is no author.
- **No second cover** (`book/coverPage.ts`): when the first page with content is only a picture and its bytes are the
  cover's, opening marks that chapter `repeatsCover` and the paginator gives it 0 pages. The chapter stays in the book, so
  units, TOC targets and saved positions do not move; a position on it opens the first page after it. The scroll view
  and exports still show it, except an SVG cover page in the HTML export, which already starts with the cover. Comics are not marked: their first picture is a page of the comic, and the closed cover can
  crop it.
- **Fonts** (`bookFonts.ts`): the web fonts are split by `unicode-range`, so `document.fonts.ready` says nothing about
  a file no text has asked for yet. `loadBookFonts` asks for the upright and italic faces with the book's own
  characters and waits up to 3 s; when they come later, `ReflowBookView` paginates once more (`fontEpoch`). Without
  it the same book had a different page count from one load to the next.
- **Cut chapters** (`Chapter.continued`, see `formats.md`): a part that goes on mid-chapter starts on the last page of
  the part before it. `continuationOffset` gives the height to skip (`.pt-offset`, never more than a page),
  `PageMap.refs(index)` lists every part drawn on a page, and `.pt-viewport` stacks them.
- **No blank pages** (`blankPages.ts`): after a unit is measured, `inkedColumns` marks the columns that hold visible
  text, a picture, a background picture or generated text. `keptColumns` drops the rest, so forced breaks, empty
  spacers, runs of `<br>`, trailing columns and blank files give no page. A column with nothing but a separator line
  (`hr`, a border) counts as blank. A unit can have 0 pages; `PageMap` then opens it on the next page with content.
  `Paginator.columnOfPage` turns a page back into its column and `pageOfColumn` turns a measured column into its page,
  so TOC links, search hits and saved positions follow. The first column of a cut chapter's next part always stays,
  since it shares its page with the part before. PDF and DjVu keep every page, because their page numbers are the
  printed ones.

Tests: `test/{layout,blankPages,bookFonts,coverPage,caseColor,runningHeads,widePictures,paginatorPictures}.test.ts`,
`test/useWidePictures.test.tsx`.

## Search

`search.ts` folds text (lowercase, strips diacritics, collapses whitespace, turns curly quotes into straight ones and
ł, đ, ø into l, d, o, and skips soft hyphens and other invisible characters) and keeps a source position for every code
unit of the folded text. Hits carry the source `start`/`end`. A page whose text cannot be read counts as empty, so the
other pages still give their hits; `book/pageTexts.ts` forgets a failed read, so the next search tries it again. Search is a plugin (`search/plugin.tsx`, see [plugins.md](plugins.md)): it
adds the button, the drawer, `Ctrl+F` and the mark on the match. Browsers without the CSS Custom Highlight API still
navigate to the match.
In a PDF the mark is drawn on the page's text layer once the page has rendered, and scroll view then moves to the match.
Moving on before that (wheel, tap, keys, slider) drops the pending move, so a slow page never pulls the reader back.
The layer is blended with `multiply`, so the print stays readable under a mark, and turned for pages with a rotation.
`textRange` counts each `<br>` of a `.textLayer` as the line break `pageText` has there. DjVu pages have no text layer,
so there the hit only opens the page.

## Fix text (`src/textRules/`)

The "Fix text" drawer (top bar action `fixText`, reflow books only, hidden in embeds) lets a reader write their own
find → replace rules for letters the automatic encoding repair (`book/encodingRepair.ts`) did not catch.

- **Rules** (`rules.ts`): `{ find, replace, regex, caseSensitive }`. Plain rules match literally and insert the
  replacement literally (`$` is not special); regex rules use JavaScript syntax with the `u` flag and `$1` groups. An
  empty find or an invalid regex is skipped and the row shows the error.
- **Rule sets** have a name, a language and a scope: this book (`bookId`, the library id) or all books. A global set
  with a language runs only on books of that language (or of unknown language). Global sets run before book sets,
  each in rule order. `language.ts` compares the languages: `cs`, `cs-CZ`, `cze`, `ces`, "Czech" and "čeština" are the
  same, and the text the reader typed is stored as it is. A global set for another language is listed under "Not used
  in this book", where it can be edited and deleted.
- **The draft** (`useRuleDraft.ts`) is held by `Reader`, so closing the drawer keeps rules that are not applied yet; it
  ends with the open book. Until the reader changes something it follows the book's saved set. "Use", "Edit" and an
  import ask before they replace a changed draft (`hasChanges` in `draft.ts`).
- **Applying** (`applyToBook.ts`): rules run on the book's shown text after the encoding repair, on chapter HTML text
  nodes only (a `<template>` walk, never tags or attributes), then chapter `text` is the new HTML `textContent`, so
  search offsets stay right. Titles, the author and TOC labels are fixed too. `useTextRules` keeps an unruled copy
  of the book, assigns the ruled text onto the book object and bumps a version that re-keys the stage, like the
  encoding fix does. Toggling the encoding fix goes through `changeBase()`, which restores the unruled text, makes the change and reapplies the rules.
- **Preview**: before/after snippets of the first matches in the current chapter and a per-rule count for the whole
  book, computed on the unruled base text. Both look at the text nodes that Apply changes (`textPieces`), so a word cut
  by formatting, such as one with a drop cap, is not counted.
- **Saving** (`store.ts`): IndexedDB store `pageturn-text-rules`; a set is saved when the reader presses Apply (on)
  or Undo (off), and enabled sets run again when the book opens. `useTextRules` changes the open book first and stores
  after; when the browser refuses, `save` answers false and the drawer says that the rules hold only until the book is
  closed (`rules.notKept`). Choosing "This book" ties a set to the open book, "All books" to none (`withScope`).
  Export and import use the JSON in `ruleSetJson.ts` (`format: "pageturn-text-rules"`, `version: 1`).
- **Deleting** a saved set takes it out of the store at once. For `UNDO_MS` (8 seconds) the drawer offers Undo, also
  after it was closed and opened again, and Undo stores the set again at its old place in the order. Changes to it that
  are not applied stay in the editor. When the browser refuses the deletion, the set comes back and the drawer says that
  it is still saved (`rules.notDeleted`). The message and its timer (`ui/UndoNotice.tsx`, `ui/useUndoList.ts`) are the
  ones the shelf uses for a removed book.
- **Submit to Pageturn** (`submit.ts`, `SubmitRules.tsx`): opens the `text-fix-rule.yml` issue form on
  `G0razd/pageturn` (label `text-fix`) prefilled with the rule set JSON, the book language, the format and the
  encoding guess. Book text is sent only when the reader ticks "Add a short snippet" and sees the editable snippet.
  A link over 8,000 characters falls back to the empty form and copies the JSON to the clipboard. Nothing leaves
  the device before the button is pressed.
- **Built-in fixes** (`builtins.ts`): every `src/book/fixes/<lang>.json` (`all.json` for any language) is a rule set
  in the export format. They are never applied by themselves; a fix that matches the open book is offered under
  "Suggested fixes" and loads into the editor. How a submitted rule becomes one is in CONTRIBUTING.md.

Tests: `test/textRules.test.ts` (rules, HTML text nodes, book layer, JSON, issue link, built-ins) and
`test/textRulesDraft.test.ts`, `test/textRulesLanguage.test.ts`, `test/ruleDraft.test.tsx` (the draft and the drawer).

## Settings (`settings.ts`)

Saved in `localStorage` (`pageturn-settings`). A change is written on top of what is stored at that moment
(`applyChange`), so two open tabs do not undo each other, and an open reader follows what another tab stores
(`useStored.ts`); each tab keeps its own view until the reader switches it. `SettingsPanel` is a tabbed popover
(bottom sheet under 640 px) with WAI-ARIA tabs (arrow keys, Home/End); the last tab is remembered in
`pageturn-settings-tab`. Tab grouping and which tabs show for reflow vs paged books and book vs scroll view live in
the pure `settingsTabs.ts` (`test/settingsTabs.test.ts`); each tab has a "Reset to defaults" button
(`DEFAULT_SETTINGS`). Text size stays above the tabs (`pinnedSettings`), so it is two taps away from the page. The
bottom sheet is at most 70 % of the screen high and scrolls inside; touch targets are 44 px. Styles: `settings.css`.

| Tab     | Settings                                                                                                                                                                                                                                                                                                    |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Theme   | layout Original/Fit/Custom (reflow only); Paper, Sepia, Night, Black (OLED, `#000` with soft grey text), Contrast (black on white), My colours (a background and a text colour the reader picks); book case and parallax tilt (book view); book colours auto/publisher/theme (reflow only); clean up titles |
| Text    | (reflow only) text size, font (serif, sans, Book = Literata, dyslexia stack, mono, Publisher), line height, justify, hyphenation                                                                                                                                                                            |
| Spacing | (reflow only) paragraph spacing, word spacing, side margins 4-80 px, top/bottom margins 4-96 px, less where the page has no room                                                                                                                                                                            |
| Page    | book view: page width, pages shown auto/one/two; scroll view: column width 30 em-full                                                                                                                                                                                                                       |
| Motion  | page turn auto/curl/3D book/slide/none, performance auto/smooth/light                                                                                                                                                                                                                                       |
| Presets | named sets of settings: save, use, save the changes, rename, delete                                                                                                                                                                                                                                         |

### Presets (`presets.ts`, `usePresets.ts`, `PresetsControl.tsx`)

A preset is a name and a copy of every setting except the view and the performance, which belong to the device. The
list is stored in `localStorage` (`pageturn-presets`) and follows changes made in another tab; `settings.preset` holds
the id of the one in use. `presetChanged` compares the saved copy with the settings, so the list says when they differ
and offers to save the changes. A taken name gets a number, a name has at most 40 characters, and deleted presets can
be put back, the last one first, until the panel closes. A preset holds the reader's own colours only when it uses
them, so applying another one keeps them. Automatic sizes are saved as `"auto"` and suit each screen; sizes set by
hand are saved as set and only shown smaller where the page has no room (`withinLimits`), so a preset made on a wide
screen is readable on a phone and is not altered there. Entries read from storage pass `storedPresets`, which repairs
them with `migrateSettings`.

### Layout modes (`layoutMode.ts`)

`layout` decides which typography settings (the keys of `FIT_LAYOUT`: everything in Text, Spacing and Page) reach a
reflow book. `shownSettings(saved, bookScale)` returns the settings the reader and the panel use; paged books take the
saved ones as they are.

- **Original** (default): the book's own look, only paginated. The stylesheet's `font-family` and `line-height`, which
  the layout stylesheet leaves out, come back from `ReflowBook.fontCss` and `lineCss` (`bookTypeCss`), and the text
  size starts at the size the book sets on `html` and `body` (`textScale`, `src/book/textScale.ts`, 70 to 200 %).
  `layout-original` on `.pt-reader` switches off our rules for paragraphs, headings and block quotes in `reader.css`.
  A book without a rule gets the browser's default and our serif. The page margins stay ours, because a book's `body`
  margin would land on the page box.
- **Fit**: our tuned layout (`FIT_LAYOUT`), whatever is saved.
- **Custom**: the saved settings. Choosing it opens the Text tab.

`settingsPatch` moves Original or Fit to Custom when a typography control changes, the text size buttons included. It
starts from what is on the screen, so only the changed value differs (in Original also the line height, 1.4 instead of
the book's). Choosing Custom itself brings the saved values back. "Reset to defaults" leaves typography alone outside
Custom. Print follows Custom, else the Fit layout; the landing hero book always uses Fit.

Settings saved before the modes have no `layout`: `migrateSettings` puts readers with a changed typography value on
Custom and the rest on Original, and turns the old default book case and parallax off once.

Tests: `test/{layoutMode,textScale,settings,settingsTabs,presets}.test.ts`; `fontCss` and `lineCss` need a browser.

### Typography and switches

Publisher sets `--pt-font: inherit`, and `fontCss` applies, so the book's own fonts show (the page falls back to the display font). The paginator
waits for the fonts embedded in the book before it measures (`embeddedFaces`).
`typographyKey` joins everything that changes the layout (layout mode, font, size, line height, justify, hyphenation,
paragraph and word spacing, margins, page width, spread mode); a change re-paginates the book view after a 220 ms
debounce so dragging a slider paginates once. Theme, page turn, performance and column width do not re-paginate.
Margins also apply to the scroll view (`--pt-margin-x/y`); column width is `--pt-column`.

Three on/off switches (`migrateSettings` fills a missing or non-boolean value with the default). Clean up titles is on
by default, the book case and parallax are off:

- **Parallax tilt** (`parallax`): `BookEngine.setParallax` adds or removes the mouse tilt listeners; off clears
  `--tilt-x` / `--tilt-y`, so the book stays flat.
- **Book case** (`bookCase`): off puts `case-off` on `.pt-reader`, which hides the leather board and the page-stack
  edges (`book3d.css`), so an open book is just its two pages.
- **Clean up titles** (`cleanTitles`): `src/book/displayTitle.ts` shows `Hemingway_Ernest-Fiesta` as
  `Hemingway Ernest Fiesta` in the reader title bar, the library cards (`shownBook`) and the converter
  (`cleanFileName`, extension kept). Hyphens, `+` and dots only split a title that looks like a file name (no spaces,
  an underscore or two separators); decimals stay. Stored metadata is never changed (`test/displayTitle.test.ts`).
  The landing hero book ignores all three.

## Book colours (`contrast.ts`, `bookColors.ts`, `useBookColors.ts`)

A book can hard-code colours that clash with the theme: Project Gutenberg's R.U.R. has `#efefef` boxes in inline
styles, so the light text of Night stood on light grey. `useBookColors` returns a stylesheet that `Reader` renders after
the book's own CSS. Setting `bookColors`:

- **Auto** (default): colours in the book's stylesheets are dropped when the book opens (`scopeBookStyles`); inline colours
  (`style`, `bgcolor`, `color`) stay while they can be read. `unreadableUnits` measures each chapter that has inline
  colours (`hasOwnColors`) in a hidden copy without pictures: text under 3:1 (`MIN_CONTRAST`) against its own
  background, text over a background picture and colours it cannot parse (`color()`, `lab()`) count as unreadable.
  Those chapters get `themeColorsCss`: theme text, no backgrounds, links in `--pt-link`, pictures and SVG untouched.
  It is measured again when the theme or the text changes; nothing is paginated again.
- **Keep publisher colours**: inline colours stay and the stylesheet colours come back from `ReflowBook.colorCss`
  (`colorCss`, where the colours of `html` and `body` become `--paper` and `--ink` of the view). A book that sets any
  colour gets a white page with black text under its own rules, as other readers do, whatever the theme. No repair runs.
- **My colours** (`ownColors.ts`): `ownColorsStyle` makes every reader colour (page, bars, desk, links, controls) from
  the picked background and text, set inline on `.pt-reader`. Under a contrast of 4.5 to 1 the panel warns and offers
  black or white text, whichever stands out on that background; only the page shows such a pair, the bars and panels
  already use the readable text, so the way back stays visible. It counts as a theme for the rules here.
- **Always theme colours**: `themeColorsCss` for the whole book.

`sanitizeHtml` removes `!important` from inline colours, since nothing could override them. `--pt-link` is the colour of
links on the page per theme, at least 3:1 on its paper. Not covered: opacity, text
drawn in SVG, colours inside `@layer` or `@supports`, and `body.<class>` rules, which count as `body`. Export and print do not use any of this.

Tests: `test/{bookColors,ownColors,sanitize,settings}.test.ts`; the CSS itself needs a browser.

## Focus and fullscreen

The Focus button (and the `F` key) hides the top and bottom bars (`.focus`, `.bars-hidden`) and the stage takes
the whole viewport, so both book views re-measure. The bars return on a tap in the middle third of the stage
(`isMiddleThird`; a mouse click in the middle of two pages turns the page), on mouse move to the top or bottom
48 px (`revealOnPointer`, released beyond 140 px; it ignores touch and pen, so a second tap in the middle hides the bars again) and on `Esc` (which first closes an open panel). They stay while the settings popover is open. The Fullscreen button
uses the Fullscreen API and is hidden where `document.fullscreenEnabled` is false (iOS Safari). In another app's page
(`contained`) the reader fills its box instead of the window: [package.md](package.md).

## Define and explain (`src/lookup/`)

Selecting text in the book view (`.flip-page`), the scroll view (`.pt-scroll-article`) or the PDF text layer (`.textLayer`)
shows `plugins/SelectionBar.tsx` (mounted once in `Reader.tsx`) after the selection settles (220 ms, and after the
pointer is released, or cancelled: Android ends a long press with `pointercancel`): Define, Explain (both from `lookup/plugin.tsx`, see [plugins.md](plugins.md)), Copy. It sits above the selection, below when there is no room, and below on touch so it
stays clear of the native menu (`placeFloating`). It hides on collapse, scroll, resize, a new press and `Esc`;
`D` / `E` run Define / Explain while it shows. Define needs at most 3 words (48 characters), Explain at most 8 (120).

- **Language** (`language.ts`, pure): the book language (BCP-47 or ISO 639-2) is checked against the text. Script decides
  non-Latin text (kana means Japanese, han alone is Chinese unless the book is Japanese, `іїєґ` Ukrainian, `ыэъё`
  Russian); distinctive letters decide Latin text, but the book language wins when it explains them. No signal: the book
  language if Latin-script, else English. The card has a select to override it.
- **Define** (`dictionary.ts`, `lookup.ts`): English single words try the Free Dictionary API first, then Wiktionary
  (`en.wiktionary.org/api/rest_v1/page/definition`, group of the language, else the English group; the lowercase form
  is tried on 404). Wiktionary HTML is reduced to plain text by `htmlToText` (tags stripped, nested lists dropped,
  entities decoded) and rendered as React text, never as HTML.
- **Explain** (`wikipedia.ts`): the Wikipedia REST summary in the detected language, then the title search and the
  summary of the top hit, then the same on English Wikipedia. Extract, thumbnail and a "Read on Wikipedia" link.
- **Card** (`LookupCard.tsx`, `useLookup.ts`, `lookup.css`): popover, bottom sheet under 640 px. Skeleton while loading,
  "No definition found", retry on error, "Needs a connection" when `navigator.onLine` is false. Results are cached in
  memory per session; a new lookup aborts the one in flight. All text is in `strings.ts`.
- **Privacy**: nothing is sent until the user taps Define or Explain; then the selected word or phrase goes to
  Wiktionary, Wikipedia or the Free Dictionary API.

Tests: `test/{lookupLanguage,lookupText,lookupParsers}.test.ts` (fixtures shaped like the real API responses).

## Copy (`copyText.ts`, `selectionText.ts`)

Copying a selection anywhere in the reader puts only plain text on the clipboard (`copyAsPlainText` on the root
`onCopy`): no theme colours, fonts or HTML. `plainCopyText` drops soft hyphens, zero-width spaces, word
joiners and byte order marks, but keeps U+200C and U+200D, which Persian, Hindi and joined emoji are spelled with. It turns
non-breaking and other odd spaces into one space, trims each line and keeps at most one blank line between
paragraphs. Inputs and text areas keep the browser's own copy. It also covers PDF text-layer selections.
`selectionText` takes the browser's text of a selection, unless the selection holds a formula: then the text comes from
its DOM, with each formula as a line (`mathLine`, below). The selection bar uses it too, through `copyAllText`, because an embed without `clipboard-write` is refused the clipboard API; if the textarea way fails as well, a notice says so and the text stays selected. Tests: `test/{copyText,selectionText}.test.ts`.

## Export and convert (`src/export/`)

`runExport(book, format, { onProgress, signal, originalFile? })` is the one entry. `exportFormats(book)` lists the formats
per book kind (reflow: copy, txt, md, html, epub, pdf-print; PDF: the same with the original file instead of print;
DjVu: print renders every page); `exportFileName(title, ext)` keeps Unicode letters and strips `\/:*?"<>|`.

- **One model** (`model.ts`): a reflow book or a paged book plus its extracted page texts becomes an `ExportBook`
  (chapters as sanitized html, toc as chapter indexes). Paged books get one chapter per 20 pages of `<p>` blocks. A
  paragraph belongs to the chapter of the page it starts on, and a chapter whose text all belongs to the one before joins
  it. A toc entry points to `<a id="page-N">` where the text of its page starts, or of the next page with text. Chapters that `splitLargeChapters` cut for the reader are joined again
  (`joinSplitChapters`), and the toc and `data-unit` links follow, so no format sees the cuts. Every format is built from that model, so a format never reads the book kind.
- **Paragraphs of a paged book** (`pageParagraphs.ts`): PDF pages give one line break per line and none between
  paragraphs, so `book/text.ts#joinLines` joins the lines (shared with `reflowOcrPages`, which has its own rules). A word
  split at a line end is joined when the next line starts in lowercase (`extractPageTexts` turns a soft or typographic
  hyphen at a line end into `-` first). Exports read `PagedBook.paragraphText` where a book has it: for a PDF it is the
  page text with a blank line before each line that the page itself sets apart (`formats.md`). A paragraph starts after a blank line; unless the next line starts in
  lowercase, after a line under 60% of the median, after a finished sentence at a page edge, or after one whose line had
  room for the next word (shorter than the median even with it); and at a quote or dash after a
  finished sentence.
- **Page numbers of a paged book** (`book/pageNumbers.ts`, also used for a ZIP of text pages): a number (Arabic or Roman) alone on the first or last line of a
  page is dropped only when it belongs to the run of page numbers around it, at most one per page. A run is the numbers
  that count up with the pages, each with another up to two pages away. It counts as page numbers when it is longer than
  the stretch of pages without numbers around it and no longer run covers the same pages; of two equal runs, Arabic wins
  over Roman and the outer line over the inner one, and if that does not decide, both stay. Numbers from 1000 to 2100 may
  be years: fewer than five of them go only when a gap in the PDF sets them apart, and never next to a longer run of
  smaller numbers. In doubt a number stays, since a stray page number is better than a lost word.
- **Running headers and footers** (`pageParagraphs.ts`, `book/repeatedLines.ts`):
  a first or last line that repeats on a page nearby (a running header or footer) stays, as its own paragraph beside
  the paragraph it would interrupt.
- **No text**: when no chapter holds text (`text.ts#hasText`), `runExport` throws the translated `export.noText` before it
  builds a file: for a PDF or DjVu in every text format, for a comic in copy, TXT and Markdown.
- **Text** (`text.ts`): blocks come from the DOM (block elements, also inside inline ones; `br` is a line break; a
  table row is one line with a tab between cells, `|` in Markdown), titles are headings (`model.ts#titlesInText`: not
  the page ranges of a PDF or DjVu, which only the contents list shows, nor a first chapter named like the book), a
  blank line separates paragraphs, then `plainCopyText` cleans it. `extractPageTexts` reads every page, calls
  `onProgress(done, total)` and throws on `signal` abort. **Markdown** (`markdown.ts`): headings, emphasis, links
  (only http, mailto, tel), nested lists, blockquotes, code; a heading is always one line, and text that
  Markdown would read as markup (`<`, or `#`, `>`, `-`, `+`, `1.` at the start of a line) gets a backslash; images are
  dropped unless `imageName` names them.
- **Formulas** (`mathLine.ts`): TXT, Markdown and copied text write MathML as one line: `(a)/(b)`, `a^b`, `a_b`, `sqrt(a)`,
  `root(3)(a)`, a matrix as `a b; c d`. A part of more than one sign gets brackets, an element it does not know keeps its
  text, and a formula with `display="block"` gets its own line. HTML and EPUB keep the MathML. Tests: `test/mathLine.test.ts`.
- **HTML** (`html.ts`): one file, default css then the book css, title, toc, chapters; `blob:` images are fetched
  and inlined as data URLs, failed ones removed. Each chapter section has the class `book-content`, so the scoped book
  css applies. **EPUB** (`epub.ts`): EPUB 3 zipped with `fflate`, `mimetype` first
  and stored; chapters go through `XMLSerializer` (attributes with a colon dropped, except `xlink:href` on SVG
  pictures; invalid XML characters stripped); images land in `OEBPS/images/`, the cover gets `cover-image`; `nav.xhtml` falls back to chapter titles;
  chapters with an `<svg>` are marked `properties="svg"`. The scope in the book css becomes `body` (`bookCss.ts#bodyCss`),
  not a class on `<body>`: opening a book drops the classes of its body, so an exported EPUB would lose its look when
  opened again. `withoutDeadAddresses` takes `blob:` addresses out of the css in both formats; a `blob:` picture in a
  `style` attribute is collected and rewritten like an `img`, or becomes `none` when it cannot be read. Sound and video are
  not exported: `dropSessionMedia` removes a player whose only addresses are `blob:` (an address on the internet is dropped when the book opens). SVG pictures (`image`,
  `feImage`) are collected and rewritten like `img`, always to `xlink:href`, because older e-readers do not know `href`.
- **Links** (`links.ts`): `placeFinder` maps every id to the chapter that holds it, once per export. `rewriteLinks` and
  both contents lists use it: `chapter-<n>.xhtml#<id>` in EPUB, `#<id>` or `#ch-<n>` in HTML. A link whose id is gone
  opens the start of its chapter; one with no chapter either loses its `href`. Print does the same with `#<id>` or
  `#pt-s<n>`, the first section of the chapter.
- **Unknown language** (`language.ts`): no exporter guesses. A book with no language, or with `und`, gives HTML and print
  pages without `lang`, printed with manual hyphens only, and an EPUB marked `und`, because EPUB requires the field.
- **PDF** (`print.ts`, `printDocument.ts`, `printOptions.ts`): the book is printed from a hidden iframe (a blob URL
  of one built HTML document, in a sandbox without scripts: `createPrintFrame`), after its images decode and its fonts load (3 s cap); the iframe goes on `afterprint`,
  and `afterPrint(callback)` runs a callback then (or at once when nothing is printing). The document is a real book:
  a cover page (the cover image filling the page, `object-fit: contain`, margin 0), a title page, an optional contents
  page (links, no page numbers: no browser supports `target-counter`), then the text inside `.book-content` with the viewer's typography
  (reader font, line height, paragraph spacing, justify, hyphenation in the book's `lang`, off when it is unknown; 11pt, 10pt on A5 and
  6x9) and the book css after it, as in the viewer. Pages have mirrored margins (inner wider than outer:
  `@page` sets the right page, `@page :left` swaps them). Tables may break across pages (a Gutenberg illustration
  table with `break-inside: avoid` left most of a page empty); only figures avoid breaks, and runs of three or more
  `<br>` spacers are hidden. Running heads use CSS Paged Media margin boxes: `@page :left`
  carries the book title (`bookHead`: subtitle after `/`, `|` or `: ` dropped) top left, and each section gets a
  named page (`page: pt-s<n>`) whose `@page pt-s<n>:right` rule carries its head top right; `@bottom-center` holds
  `counter(page)`. Cover and front pages are the named pages `pt-cover` and `pt-front` with every margin box off.
  Book css goes into every `<style>` through `escape.ts#styleText`, in the HTML export too.
  Titles go into CSS through `cssString` (quotes, backslashes, controls and `<`/`>` escaped) and `shortHead` (60
  characters). `printSections` cuts each unit at its top-level chapter starts (the top heading level among the
  unit's direct children, h1 or h2, or `class="chapter"`; never before the first content; single wrapper elements
  are kept around every part), because Gutenberg books hold the whole book in one unit. In a unit over 32 000
  characters whose h1 is the only one in the book, that h1 is the book's title and the h2s are the chapters; headings
  that directly follow the title stay on its page. A section's head is its first
  real heading (h1 to h4, then the viewer's `HEADING_SELECTOR`), else the unit's running head. The contents page
  (`printTocLines`) lists the sections that start with a heading (repeats and "Contents" entries dropped), and falls
  back to the book's toc when that has at least as many entries; every section has the id `pt-s<n>`. Options
  (`PrintOptions`): paper A4, Letter, A5, 6x9 in (`defaultPaper`: Letter for US, CA, MX and other Letter regions of
  the first browser language, else A4), margins normal or narrow (`pageGeometry`: top, inner, outer, bottom; A5 normal 22/22/18/22 mm), header, footer, contents; stored
  with the typography as `pageturn-print` by `usePrintSetup`, and `runExport` reads that store when the caller
  passes no `print` setup (the reader does not). DjVu pages are drawn to canvases and printed one image per page on
  the chosen paper (`buildPagesDocument`). A comic (`ExportBook.pageImages`) prints the same way from its own pictures:
  each fills a page as far as its shape allows, with no cover page, title page, contents, header or margins.
  - **Browser support.** Chromium 131+ (Chrome, Edge) prints the margin boxes and named pages. Chromium has no
    `:nth()` page selector and `:first` matches only the first page of the document, so a chapter's opening page
    still shows its running head; `break-before: right` acts as a plain page break, so chapters start on a new page,
    not always a right one. Firefox and Safari ignore the margin boxes: the same layout prints with no header or
    footer.
- **Print options and preview** (`PrintOptionsForm.tsx`, `PrintPreview.tsx`, `printPreview.ts`): the export panel
  shows the options under the formats when `pdf-print` is offered; the converter shows them for a PDF target (paper
  only for DjVu and comics, `isPicturesOnly`, none for a PDF source, which downloads the original). For a reflow source the converter opens the
  book a second time (`usePreviewBook`, destroyed when the file changes) and renders `buildPreviewDocument` in a
  scaled `sandbox="allow-same-origin"` iframe: the cover or title page, then the first two pages of the first
  section with 400 or more characters, with the same body css and drawn header and footer. A comic shows its first three
  pictures. Its page numbers assume
  one page per earlier section, so they are approximate; the page break is cut at the content height, not at a line.
- `download.ts`: `downloadBlob`, `copyAllText` (clipboard API, textarea fallback).
- **A refused copy.** Firefox and Safari allow a copy only for a short time after a click, and reading a long PDF can take
  longer. `copyText` then throws `CopyRefused` with the text, the controller goes to `copyReady`, and `ExportStatus` shows
  a Copy button that writes the kept text on the new click. In the package `exportBook` rejects with `Copy failed`.
  Test: `test/copyRefused.test.tsx`.

**Where the UI lives.** `exportController.ts` is a framework-free state machine (`idle`, `running` with optional
`{done, total}` progress, `done` with the `ExportResult`, `cancelled`, `copyReady` with the text of a refused copy, `failed`); `start(key, job)` runs one job at a
time, `cancel()` aborts its `AbortSignal` and ignores any late result or progress, `reset()` clears a finished state.
`useExport()` wraps it with `useSyncExternalStore` and cancels on unmount. `ExportStatus` renders the state (meter,
pages done of total, Cancel, success or error line) and `ExportPanel` lists the formats.

- **Reader**: the download button in the top bar opens a right `Drawer` with `ExportPanel`. `Reader` holds `useExport`, so
  a running export survives closing the drawer. Formats come from `exportFormats(book)`; `pdf-original` is dropped
  unless `App` passed `originalFile` (the stored or just opened file). The panel links "Convert another file" to
  `#/convert`. Hidden in embeds.
- **Converter** (`src/convert/`): `#/convert?from=<ext>&to=<epub|pdf|txt|md|html>` (`route.ts`, `parseConvertRoute`;
  unknown values are dropped). `Converter.tsx` takes a file (button or drop), shows the detected format
  (`detectFormat`), a target picker preselected from `to`, and runs `convertFile`: `openBook`, `runExport`, then
  `book.destroy()` (through `afterPrint` for PDF print). `pdf` means print, or the original file for a PDF source. Nothing
  is saved to the library; `App` renders it before the library so no library flash. `from` sets the file input `accept`.

Tests: `test/pdfExport.test.ts`, `test/pageNumbers.test.ts`, `test/export{Formats,Text,Containers,Look,Links,CutChapters,Controller,Print}.test.ts`, `test/printOptionsForm.test.tsx`, `test/convertRoute.test.ts`.

## Performance (`src/perf/`)

Setting: Auto / Smooth / Light. `isLight(setting, device)` is true for Light, or for Auto on a slow device.
Light mode (class `perf-light` on `.pt-reader`):

- page turn Curl and 3D book become Slide, Auto picks Slide (`effectiveTurn`); no page shadows, gradients, backdrop blur or entry animations;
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
use `content-visibility: auto` (see "Jumps in scroll view"), resize is debounced 180 ms (`useElementSize`), and FlipBook empties pages beyond the keep range.

Tests: `test/{layout,settings,settingsImmersive,perf}.test.ts`.
