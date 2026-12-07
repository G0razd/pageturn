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

## DjVu (`src/book/djvu.ts`)

DjVu.js 0.5.4 by RussCoder, GPL-2.0+, is vendored unmodified at `public/vendor/djvu/djvu.js` (licence texts beside it).
It is never imported into the bundle: it stays a separate file, injected once as a `<script>` on the first DjVu
open (promise-cached) and used through the global `DjVu` (`src/types/djvu.d.ts`). It is excluded from the precache.
A `DjVu.Worker` holds the document. Pages are decoded one at a time through a queue (aborted renders are skipped) and
the last 6 decoded `ImageData` objects are cached. The page is drawn scaled to `cssWidth × pixelRatio`. The page
aspect comes from the page info (`getWidth` / `getHeight`) without decoding the image. Search text is `getText()` and
the TOC is the NAVM bookmarks, with `#<page>` URLs mapped to page indexes (named targets get no link). Rotated pages
(DjVu flags 5 and 6) report the unrotated aspect. Files that are not a DjVu are rejected by the sniff.
