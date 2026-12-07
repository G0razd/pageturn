# Opening books

`openBook(file, name)` (`src/book/open.ts`) sniffs the bytes first and the extension second (`detectFormat`). The
first 2 KB decide: `%PDF-` → PDF, `AT&TFORM` with `DJVU` or `DJVM` at offset 12 → DjVu, `BOOKMOBI` at offset 60 → MOBI (`.azw3` by name → `azw3`), `Rar!` → RAR, a ZIP
(`PK`) → EPUB (first entry `mimetype` = `application/epub+zip`, or a `.epub` name), FBZ (first entry `.fb2`, or
a `.fbz` / `.fb2.zip` name), CBZ (first entry an image, or a `.cbz` name) or else the generic ZIP. Text content with no
NUL bytes → FB2 (`<FictionBook` root; a `.fb2` name with any XML), HTML (`<!doctype html` / `<html` root; a `.html`,
`.htm`, `.xhtml` name with markup) or TXT (`.txt`, `.text` name only). Anything else is rejected. The format modules
are lazy-loaded chunks (`ACCEPTED_EXTENSIONS` lists the extensions the file pickers offer).

## MOBI / AZW3 / EPUB (`mobi.ts`, `epub.ts`, shared `foliate.ts`)

foliate-js `MOBI` parses MOBI6 and KF8 (and combo files, preferring KF8). foliate-js `EPUB` reads EPUB 2/3 through a
loader over the ZIP entries (fflate `unzip`). Both give the same book shape, and `foliate.ts#reflowBook` turns it
into a `ReflowBook`. Each section's `load()` gives a blob URL of an HTML document with images and stylesheets
already rewritten to blob URLs. We then:

1. Parse each section (XHTML first, HTML on a parser error). Sections with `linear: "no"` are skipped. Every kept
   section becomes one **unit** (a chapter).
2. Resolve every internal link (`filepos:` in MOBI6, `kindle:pos:` in KF8, a path relative to the section in EPUB,
   made absolute with `section.resolveHref`) and every TOC entry to a target element.
   Targets without an id get `pt<n>`.
3. Prefix every id with `c<unit>-`, so ids stay unique when all chapters share one DOM (scroll view). Internal
   links become `href="#<id>" data-unit data-anchor`. External links open in a new tab.
4. Collect the book CSS (linked blobs and `<style>`) and **scope** it under `.book-content`
   (`sanitize.ts#scopeCss`). `html`/`body`/`:root` selectors map to the scope. Layout-breaking properties (position,
   columns) and theming properties (color, background, font-family, line-height) are dropped so the reader's themes
   and settings win.
5. Sanitise each body with DOMPurify. `blob:` and `data:` URLs are allowed, and scripts, forms, iframes and
   styles are removed.

A chapter's `text` is the `textContent` of the sanitised HTML. Search offsets index into it, and `textRange`
maps them back to a DOM `Range` over the same HTML.

Chapter titles: the first TOC entry pointing into a unit, else the first heading (`headings.ts`: `h1`–`h4` or a short
element whose class mentions chapter/title/heading), else the previous chapter's title. A unit with none of these is `Section <n>` in the TOC. Running heads treat that
label as untitled and show the previous title (the book title at the start), so a book with no chapter markup at
all, such as a whole novel in one MOBI section, shows its title instead of "Section 3".

## Repairing C1 controls (`c1Repair.ts`)

Some MOBI files say UTF-8 but carry a few Windows code page bytes that were read as Latin-1, so letters such as ž, š, ť, Š and Ž arrive as the C1 controls U+0080–U+009F (the Czech "Komu zvoní hrana" MOBI is one). C1 controls never appear in real text, so `openBook` repairs every reflow book before splitting, with no prompt: each control is decoded as the byte it was in Windows-1250 when the book language is Central European (cs, sk, pl, hu, hr, sl, bs, ro, sq) or the text holds a 1250-only byte (0x8D, 0x8F, 0x9D), else in Windows-1252. Chapter html, text and titles, TOC labels, title and author are repaired; a book with no C1 controls is returned as is.

## Splitting big chapters (`splitChapters.ts`)

`openBook` passes every reflow book through `splitLargeChapters`: a chapter over 32 000 characters of HTML is cut
into parts of about 16 000 at block boundaries, descending into wrapper `div`/`section`s (the wrapper is cloned
around each part, its id kept on the first only). Parts keep the chapter's title. TOC targets and `data-unit` links
move to the part that holds their anchor, later units shift. Every book page lays out its whole unit as columns,
so a MOBI that is one 1.3 MB section made every page lay out the entire book; parts keep a page turn to one small
layout. Tests: `test/splitChapters.test.ts`.

## FB2 / FBZ (`fb2.ts`)

foliate-js `makeFB2` builds one section per top-level `<section>` of the first body and converts images (base64
`<binary>`) to `data:` URLs, so they show. `fb2.ts` adapts the book for `reflowBook`: `isExternal`, a per-section
`resolveHref` (so `#note` links across sections resolve), a promise-returning `getCover` (foliate returns `null`
without a cover), and notes bodies are kept as a last chapter (foliate marks them `linear: "no"`). FBZ (`.fbz`,
`.fb2.zip`) is a ZIP holding one `.fb2`, which is unzipped and opened the same way.

## Comics: CBZ (`comic.ts`)

foliate-js `comic-book.js` was not used: its sections are bare `<img>` pages with no anchors and a TOC without
resolvable targets, which `reflowBook` cannot link. `openComic` builds the `ReflowBook` itself: images are natural-sorted
by path (`naturalCompare`; hidden files and `__MACOSX` skipped), each becomes one chapter holding
`<img class="pt-full-image">` with a blob URL (`css` makes it fill the page), the TOC lists the file names and the cover
is the first image. Chapter `text` is empty, so search finds nothing in a comic.

## Plain text (`text.ts`, `txt.ts`)

`decodeText` tries UTF-8 with `fatal: true`, then windows-1250 or windows-1252, whichever has more of its own
accented letters. `splitText` cuts chapters at `Chapter N` / `Kapitola N` lines (up to 80 characters), a bare
`CHAPTER`, roman numerals alone on a line, and `#` markdown headings. Text with no heading is cut into chunks of about
50k characters at paragraph boundaries (an oversized paragraph is cut at line breaks). Paragraphs come from blank lines;
single newlines become `<br>` only in blocks whose lines are all short (poetry), otherwise a space. Everything is
HTML-escaped (`sectionHtml`). `txt.ts#textBook` turns the sections into a `ReflowBook` (`format: "txt"`).

## HTML (`html.ts`)

One file is one book. The body goes through `sanitizeHtml` (styles are dropped), is cut into chapters at every `h1` /
`h2` with DOM ranges, ids are prefixed per chapter and `#` links are rewired to `data-unit` / `data-anchor` like in
`foliate.ts`. The title is `<title>`, else the file name. Relative images do not resolve (only `data:` and `blob:`).

## Archives: ZIP, RAR, CBR (`archive.ts`, `zip.ts`, `rar.ts`)

ZIP (fflate, `zip.ts#openZip`) and RAR (`node-unrar-js`, MIT, wasm loaded with a Vite `?url` import, `rar.ts`, a lazy
chunk) both produce `entries: Map<path, bytes>` and share `archive.ts#openArchive`. `.cbr` is a RAR and goes the same
way, so the book type is decided after listing the entries:

1. An e-book inside (`epub`, `mobi`, `azw3`, `azw`, `prc`, `fb2`, `pdf`, `djvu`, `djv`, `cbz`; the largest if several) is opened
   through `openBook`.
2. More than half the files are images → comic (`openComic`).
3. More than half are `.txt` / `.html` files → a page-per-file text book: pages are natural-sorted by path, and
   `text.ts#reflowOcrPages` joins the OCR lines: a line break inside a paragraph is a space, a line ending in `-` before a
   lowercase letter joins without the hyphen, a paragraph starts after a blank line, after a short (< 60% of the median
   line) sentence-ending line, or before a line opening with a dialogue dash or quote (`“ „ " – — » >> ,,`). A page
   number on the first or last line of a page is dropped. A bare number alone between blank lines becomes a `# N`
   heading, and `Kapitola N` / roman numerals stay on their own line, so `splitText` makes chapters of them. HTML pages
   are reduced to their text first. Hidden files are ignored.
4. Otherwise an error lists what was found (`3 × .xyz`).

The RAR wasm (~200 kB) is excluded from the workbox precache and cached at runtime (`cacheName: "wasm"`). Encrypted
or multi-volume RARs fail with the extractor's error.

## PDF (`src/book/pdf.ts`)

pdf.js 4.10.38 (same version as vymenne-listy). Units are pages. The outline becomes the TOC, with destinations
resolved to page indexes. `pageText(i)` extracts and caches page text for search.

Both PDF and DjVu open as a `PagedBook` (`kind: "paged"`): `pageCount`, `toc`, `pageText(i)`, `pageAspect(i)` and
`renderPage(i, canvas, cssWidth, pixelRatio, signal)`. The views and the library thumbnail call it through
`reader/pageRender.ts#renderBookPage`, which applies the performance pixel ratio and aborts on `cancel()`.

PDF pages also have a selectable, transparent text layer: the optional `PagedBook.renderTextLayer(i, container,
cssWidth, signal)` runs pdf.js `TextLayer` into a `.textLayer` div next to the canvas (`pageSheet.ts#createPageSheet`
builds the canvas + layer wrapper for both views, rules in `reader/textLayer.css`). `--scale-factor` is
`textLayerScale(pageWidth, cssWidth)`, so glyphs line up with the canvas. `cancel()` aborts it and empties the layer.
DjVu has none (its `getText()` carries no positions). Scanned PDFs have no text at all (needs OCR).

Broken text encodings (`textEncoding.ts`, pure): some PDFs have fonts whose codes map to the wrong characters. The
real case is a Czech PDF whose text comes out as Windows-1250 bytes shown as Mac Roman glyphs (`sta¯ec` for `stařec`,
`ryb·¯` for `rybář`). `detectTextFix(sample)` fires when a sample (8 pages spread over the book) has at least 5 odd
symbols and one of three fixes scores better (valid Czech/Slovak/Polish/German letters minus 2 per odd symbol):
`macintosh` and `windows-1252` re-read each glyph as that charset's byte and decode it as Windows-1250 (tables come
from `TextDecoder`), `marks` joins spacing carons/acutes after a letter and NFC-normalises. `openPdf` detects at open and
exposes `PagedBook.textFix` (`fix`, `isEnabled`, `setEnabled`); when enabled, `pageText` and the text layer spans are
fixed. The choice is kept per PDF fingerprint in `localStorage` (`pageturn-text-fix`, `textFixChoice.ts`), default on.
`TextFixNotice` (top of the stage) says so and toggles Keep original / Fix text; toggling remounts the views.
Tests: `test/textEncoding.test.ts`, `test/textLayerScale.test.ts`.

## DjVu (`src/book/djvu.ts`)

DjVu.js 0.5.4 by RussCoder, GPL-2.0+, is vendored unmodified at `public/vendor/djvu/djvu.js` (licence texts beside it).
It is never imported into the bundle: it stays a separate file, injected once as a `<script>` on the first DjVu
open (promise-cached) and used through the global `DjVu` (`src/types/djvu.d.ts`). It is excluded from the precache.
A `DjVu.Worker` holds the document. Pages are decoded one at a time through a queue (aborted renders are skipped) and
the last 6 decoded `ImageData` objects are cached. The page is drawn scaled to `cssWidth × pixelRatio`. The page
aspect comes from the page info (`getWidth` / `getHeight`) without decoding the image. Search text is `getText()` and
the TOC is the NAVM bookmarks, with `#<page>` URLs mapped to page indexes (named targets get no link). Rotated pages
(DjVu flags 5 and 6) report the unrotated aspect. Files that are not a DjVu are rejected by the sniff.
