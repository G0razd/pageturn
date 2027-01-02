# Opening books

`openBook(file, name)` (`src/book/open.ts`) sniffs the bytes first and the extension second (`detectFormat`). The
first 2 KB decide: `%PDF-` → PDF, `AT&TFORM` with `DJVU` or `DJVM` at offset 12 → DjVu, `BOOKMOBI` at offset 60 → MOBI (`.azw3` by name → `azw3`), `Rar!` → RAR, a ZIP
(`PK`) → EPUB (first entry `mimetype` = `application/epub+zip`, or a `.epub` name), FBZ (first entry `.fb2`, or
a `.fbz` / `.fb2.zip` name), CBZ (a `.cbz` name), ODT (first entry `mimetype` = `application/vnd.oasis.opendocument.text`, or a `.odt` name), DOCX (a `.docx` / `.docm` / `.dotx` / `.dotm` name, or a `word/document.xml` entry in the ZIP central directory) or else the generic ZIP, also when its first entry is a picture (see Archives). `D0 CF 11 E0` (a compound file) → legacy Word `.doc`; `{\rtf` → RTF. Text content with no
NUL bytes, or UTF-16 with a byte order mark (HTML and TXT only) → FB2 (`<FictionBook` root; a `.fb2` name with any XML), HTML (`<!doctype html` / `<html` root; a `.html`,
`.htm`, `.xhtml` name with markup) or TXT (`.txt`, `.text` name only). Anything else is rejected. The format modules
are lazy-loaded chunks (`ACCEPTED_EXTENSIONS` lists the extensions the file pickers offer).

## Oldest supported browsers

PDF needs Safari and iOS 16.4 or newer; EPUB also opens in Safari 16.0. Both were checked with the built app in WebKit
16.4 and 16.0. Vite lowers syntax for old browsers but adds no missing functions, so two are covered here:

- **PDF** imports pdf.js and its worker from `pdfjs-dist/legacy/build`, which bring `Promise.withResolvers` (Safari
  17.4) and other missing functions. Library and worker must come from the same folder. Vite copies the worker as it is,
  and its static class blocks set the 16.4 limit.
- **EPUB** needs `Object.groupBy` and `Map.groupBy` (Safari 17.4) for foliate-js; `groupBy.ts#defineGroupBy` adds them
  when they are missing.

A lookbehind (`(?<=`, `(?<!`) in any pattern of the main script stops the whole app below Safari 16.4, so write the
pattern without one. Tests: `test/oldBrowsers.test.ts`.

## MOBI / AZW3 / EPUB (`mobi.ts`, `epub.ts`, shared `foliate.ts`)

foliate-js `MOBI` parses MOBI6 and KF8 (and combo files, preferring KF8). A MOBI6 book is read as HTML, where
`<br></br>` means two breaks, so `mobiBreaks.ts#singleBreaks` first makes it one; verse was double spaced without it.
foliate-js `EPUB` reads EPUB 2/3 through a loader over the ZIP entries (fflate `unzip`). A chapter name is looked up as written, then with its `%` escapes decoded (`Q%26A.xhtml` finds
`Q&A.xhtml`). Both give the same book shape, and `foliate.ts#reflowBook` turns it
into a `ReflowBook`. Each section's `load()` gives a blob URL of an HTML document with images and stylesheets
already rewritten to blob URLs. We then:

1. Parse each section (XHTML first, HTML on a parser error). A section with `linear: "no"` is loaded only when a
   loaded section or the contents list links to it (`loadSectionDocuments`), and comes after all the others, so saved
   places keep their unit; an unlinked one is skipped. Every kept
   section becomes one **unit** (a chapter). A section whose file is missing or empty keeps its unit and shows
   `book.missingChapter`; nothing is fetched for it. CDATA in an XHTML section becomes plain text
   (`characterData.ts`), because the sanitizer drops it otherwise. A format can then change the parsed section
   (`finish`): EPUB shows an `object` that is a picture as an `img` (any other `object` keeps only its inner content)
   and drops `srcset` and `picture` sources where the `img` has a `src`, since foliate resolves only the `src`
   (`epubPictures.ts`).
2. Resolve every internal link (`filepos:` in MOBI6, `kindle:pos:` in KF8, a path relative to the section in EPUB,
   made absolute with `section.resolveHref`) and every TOC entry to a target element.
   Targets without an id get `pt<n>`. An EPUB's SVG links (`xlink:href`) become plain `href` links before foliate
   reads the file (`svgLinks.ts#plainSvgLinks`), so they resolve the same way. The other way round, an SVG picture's
   plain `href` becomes `xlink:href` (`svgLinks.ts#xlinkSvgPictures`), the only form foliate resolves for it.
   In book view only what a drawn link holds takes the tap, since an SVG link has no box of its own (`reader.css`).
3. Prefix every id with `c<unit>-`, so ids stay unique when all chapters share one DOM (scroll view). Internal
   links become `href="#<id>" data-unit data-anchor`. External links open in a new tab.
4. Collect the book CSS (linked blobs and `<style>`) and **scope** it under `.book-content`
   (`sanitize.ts#scopeBookStyles`). `html`/`body`/`:root` selectors map to the scope. Layout-breaking properties (position,
   columns) and theming properties (color, background, font-family, line-height) are dropped so the reader's themes
   and settings win; the dropped colours are kept apart in `colorCss` (`colorRule`) for "Keep publisher colours"
   (`reader.md`, "Book colours"). The root also loses its box (margin, padding, border, size, display; `keepsProperty`), wherever
   it stands in a selector list: a kept `html, body { margin: 5% }` shifted and cut every page. Its `direction` goes to
   the blocks inside, because the page columns always run from left to right.
   Vertical text is not supported: `writing-mode` and its `-webkit-` and `-epub-` forms are dropped from the book CSS and
   from inline styles, so a vertical Japanese or Chinese book is shown horizontally. Kept, it made the page columns run
   downwards and only the start of each chapter could be reached.
   A rule for only a class of the `body` (Calibre's `.calibre`) counts as a root rule too, found by matching the selector
   against each section's own `html` and `body` (`rootReach.ts`). A root rule styles the whole book only when its sheet
   and its selector reach more than half of the sections. Otherwise it stays with the sections it reaches: their content
   is wrapped in `<article class="pt-own-<unit>">` and the rule goes to that class, so the reader, print and exports all
   follow it. Such a rule never sets the page colours or the text size of the book. Tests: `test/rootStyles.test.ts`.
   An `@import` of a file in the book is replaced by that file's text, with its media condition and also inside an
   imported sheet (`cssImports.ts#sheetReader`), before the scoping, so it is cleaned like any other book style. An
   import that points to the internet, to a missing file or back to itself is left out (`epub.ts` hands foliate an empty
   sheet for the circle). Tests: `test/{cssImports,epub}.test.ts`.
   A `rem` in the book CSS or in an inline style becomes `calc(var(--pt-font-size, 1rem) * n)` (`bookRem.ts`), where `n`
   counts from the size the book sets on `html` (`textScale.ts#textSizes`), so it follows the reader's text size. A tiny
   `html` size such as `62.5%` with text sized in `rem` and no size on `body` is only a base for `rem`, so the text scale
   stays 1. Print and HTML export set `--pt-font-size` themselves; EPUB export writes plain `rem`. A `rem` in a media
   query stays as it is. Tests: `test/{bookRem,rootStyles,textScale}.test.ts`.
5. Sanitise each body with DOMPurify. `blob:` and `data:` URLs are allowed for pictures but dropped from links, and
   scripts, forms, iframes and styles are removed. Whatever the browser would load by itself keeps only an address inside
   the book (`blob:`, `data:` or `#`), so no server learns that the book was opened (`remoteAddresses.ts`): any other
   `src`, `srcset`, `poster`, `background` or SVG `href` is dropped, and a `url()` or `image-set()` address in an inline
   style, an SVG paint attribute or the book CSS becomes `data:,`, which keeps the rest of the rule. The cover of an FB2
   follows the same rule (`fb2Pictures.ts#hasOwnCover`). Tests: `test/remoteAddresses.test.ts`. Before that, a layout table (one that holds at least 80% of the body's text and 4,000 characters or
   more) becomes plain blocks (`layoutTables.ts#unwrapLayoutTables`), so DOMPurify vets the final markup: rows are
   `div.pt-unwrapped-row` (flex, cells side by side, only when a row has more than one cell) and cells
   `div.pt-unwrapped-cell` (a space after each cell and a line break after each row keep the words apart for search),
   row groups and captions become blocks, and ids, classes and colours are kept while fixed sizes, `display`,
   `float`, `position` and `flex` are dropped. `UNWRAPPED_TABLE_CSS` styles them in the reader, print and HTML
   export. A table cannot break across page columns, so R.U.R. (Gutenberg 13083), a play in one 1,797-row table,
   showed 3,085 of its 21,884 words. A body with no such table comes out unchanged. A real data table that large
   loses its column spans.
6. Keep the direction written on `<html>` or `<body>` (`rootDirection.ts#inRootDirection`, also used by `html.ts`): a
   chapter with `dir="rtl"` there is wrapped in `<div dir="rtl">`, so the reader, print and exports all follow it. The
   `body` wins over `html`, an element's own `dir` wins inside, and any other chapter stays as it was. Tests:
   `test/rootDirection.test.ts`.

A copy-protected (DRM) book is refused with `book.protected` before a chapter is read, so it is neither saved nor
converted (`protection.ts`): a MOBI or AZW3 whose PalmDOC `encryption` field is not 0, and an EPUB whose
`META-INF/encryption.xml` lists a chapter with any algorithm but the two for fonts. An EPUB that encrypts only other
files opens. The protection is only recognised, never removed. Tests: `test/protection.test.ts`.

An EPUB's reading order can name an item that is not in the manifest. foliate leaves it out of `sections` but counts it
in `resources.spine`, so `openEpub` drops it there too; links and contents entries then open the chapter they name.

An EPUB formula written with a prefix (`<m:math>`, `<mml:math>`) loses the prefix before foliate reads the file
(`mathPrefixes.ts#plainMathTags`), since DOMPurify keeps only plain MathML tags. The declaration of the prefix goes too:
with it, writing the page back to text would put the prefix on again, even on formulas written without one. A prefix that
is used but never declared is handled the same way. Tests: `test/mathPrefixes.test.ts`.

A contents entry without text (an empty link, a link that holds only a picture) is listed as "Untitled".

A chapter's `text` is the `textContent` of the sanitised HTML. Search offsets index into it, and `textRange`
maps them back to a DOM `Range` over the same HTML.

Chapter titles: the first TOC entry pointing into a unit, else the first heading (`headings.ts`: `h1`–`h4` or a short
element whose class mentions chapter/title/heading; a `<br>` or a block inside it reads as a space), else the previous chapter's title. A unit with none of these is `Section <n>` in the TOC. Running heads treat that
label as untitled and show the previous title (the book title at the start), so a book with no chapter markup at
all, such as a whole novel in one MOBI section, shows its title instead of "Section 3".

## Files inside a book (`bookFiles.ts`)

`openBook` passes every `blob:` URL a reflowed book shows (chapters, cover, stylesheets) through `withInertFiles`. Plain image, audio, video and font types stay as they are. An
SVG is rewritten by DOMPurify (`inertSvg`): scripts, event handlers, `animate` and `set` go, and `use`
may point only inside the same drawing. An untyped picture gets the type its first bytes show, and anything else becomes
`application/octet-stream`, which a browser downloads instead of opening. A new format needs nothing extra.

## Word documents (`docx.ts`, `odt.ts`, `rtf.ts`, `doc.ts`, shared `htmlBook.ts`)

View only. Each opener makes HTML and hands it to `htmlBook.ts#documentBook`, which sanitises it, splits chapters at the
two highest heading levels present (Title paragraphs, class `pt-doc-title`, are never split points and stay out of the
TOC), builds a nested TOC three levels deep (headings get `pt-h<n>` ids), links `#` targets across chapters like
`html.ts` and adds `DOCUMENT_CSS` (table borders, centred title and subtitle, notes list). Images are blob URLs revoked
by `destroy()`.

- **DOCX / DOCM / DOTX / DOTM**: mammoth 1.13.0 (BSD-2), dynamically imported so it is its own chunk. Default style map
  plus Title → `h1.pt-doc-title`, Subtitle, heading 7-9 → `h6`, Quote → `blockquote`, underline → `u`. Footnotes and
  endnotes come as mammoth's numbered list (`ol.pt-doc-notes`) at the end; warnings are dropped. Title, author and
  language from `docProps/core.xml` (fflate), language falling back to `w:docDefaults` `w:lang`, title to the file name.
  Mammoth drops equations, so `docxFormulas.ts` puts a marked run in place of each `m:oMath` before mammoth reads the
  file and swaps the marks for MathML after. A file without `m:oMath` goes to mammoth as it is.
- **ODT**: own parser (fflate + DOMParser) over `content.xml`, `styles.xml`, `meta.xml`: `text:h` outline level →
  `h1`-`h6`, Title / Subtitle / Quotations styles through the parent chain, bold, italic, underline, strike and
  super/subscript from automatic and named text styles, lists (numbered or bullet from the list style level), tables
  with col/row spans, `Pictures/` images, links, bookmarks, `text:s` spaces and notes. A frame that stores one picture
  in several formats shows the first one the browser can draw; `svg:title` and `svg:desc` become its alt text and never
  stand in the text. A list item that holds only headings (numbered headings) closes the list, so they become chapters.
  The author is `meta:initial-creator`, else `dc:creator` (the last editor). Indexes (table of contents etc.), tracked
  changes and comments are skipped. A formula object shows the MathML of its own `content.xml`, never its stand-in
  picture.
- **RTF**: own tokenizer. `\'hh` bytes decode in the current font's code page (`\fcharset` / `\cpg`) or `\ansicpg`,
  `\uN` with `\uc` skipping; bold, italic, underline, strike, super/subscript; headings from stylesheet names
  (`heading N`, `Title`) or `\outlinelevel`; tables (`\intbl`, `\cell`, `\row`), list bullets as text (`\listtext`),
  HYPERLINK fields, bookmarks, footnotes and endnotes (as notes, written `{\footnote …}` by Word or `{\*\footnote …}` by
  LibreOffice); title and author from `\info`, language from `\deflang`. Font
  and colour tables, pictures, headers and footers are skipped.
- **DOC** (Word 97-2003): text only. `CompoundFile` reads the CFB container (FAT, DIFAT, mini stream); the FIB gives the
  table stream and the CLX piece table, each piece is UTF-16 or compressed Windows-1252. Field codes are dropped and
  their results kept, paragraph and cell marks become paragraphs, then `txt.ts#textBook` (format `doc`) builds the
  chapters. Title and author come from `SummaryInformation`. The book carries `notice` (`word.docNotice`: formatting is
  lost, save as .docx) for the reader to show. Encrypted files and Word 95 or older are refused with a message.

Formulas (`formulas.ts`): `wordFormula` turns Office Math into MathML, and a part it does not know keeps its text.
`documentFormula` copies ODT MathML without its `semantics` wrapper and source annotations, which DOMPurify would leave as
text. A formula that cannot be shown sets `notice` (`word.formulaNotice`): an equation of Word's old editor or MathType in
a DOCX (`ProgID="Equation.…"`), an ODT formula without readable MathML, any formula in an RTF. A formula wider than the page scrolls sideways in its own line.

Tests: `test/word.test.ts` (synthetic DOCX, ODT, RTF and DOC built in the test).

## Repairing C1 controls (`c1Repair.ts`)

Some MOBI files say UTF-8 but carry a few Windows code page bytes that were read as Latin-1, so letters such as ž, š, ť, Š and Ž arrive as the C1 controls U+0080–U+009F (the Czech "Komu zvoní hrana" MOBI is one). C1 controls never appear in real text, so `openBook` repairs every reflow book before splitting, with no prompt: each control is decoded as the byte it was in Windows-1250 when the book language is Central European (cs, sk, pl, hu, hr, sl, bs, ro, sq) or the text holds a 1250-only byte (0x8D, 0x8F, 0x9D), else in Windows-1252. Chapter html, text and titles, TOC labels, title and author are repaired; a book with no C1 controls is returned as is.

## Repairing misread encodings (`encodingRepair.ts`)

`openBook` runs `repairBookEncoding` on every reflow book after `splitLargeChapters`, so both variants have the same
chapters. `detectEncodingRepair(sample, language)` (pure) looks at title, author and all chapter text and returns
`{ repair, confident }` or `null`:

- `utf8`: UTF-8 bytes read as Windows-1252 ("Å¾" for ž, "Ã©" for é). Each character maps back to its byte through
  the `TextDecoder` reverse table (`textEncoding.ts#reverseTable`), Latin-1 for the rest (0x81, 0x8D, 0x8F, 0x90,
  0x9D); a lead + continuation run is replaced only if it decodes as strict UTF-8. Confident at 3 or more
  sequences that outnumber the other non-ASCII letters, else borderline.
- `windows-1250`: Windows-1250 read as Windows-1252 (è→č, ø→ř, ì→ě). Needs at least 5 more Central European
  letters after the re-read, and 0.5% of all letters. Confident when the book language is Central European
  (`c1Repair.ts#isCentralEuropean`); for any other or no language only borderline, and only with 2 or more
  distinct signature letters (ì ø ³ ¹ ¾), so French, Danish and Italian text is left alone.
- `windows-1251` / `koi8-r`: Russian read as Windows-1252. Only when the language is Cyrillic or unset and at least
  half of 20+ letters are in À–ÿ; the one giving more common Russian letters wins. Always confident.

No CP852: `TextDecoder` has no table for it. The C1 repair still runs on both variants; a verdict whose result
equals the C1-repaired text is dropped, so a C1-only book opens silently as before. Otherwise the book gets
`textFix` (`TextFixControl<EncodingRepair>`): on by default when confident, off when borderline, the choice kept per
book (`format:title:author:chapters`) in `pageturn-text-fix`. `setEnabled` swaps title, author, chapters and TOC
on the same book object; the reader shows `TextFixNotice` (book wording) and remounts the stage. Tests:
`test/encodingRepair.test.ts`.

## Splitting big chapters (`splitChapters.ts`)

`openBook` passes every reflow book through `splitLargeChapters`: a chapter over 32 000 characters of HTML is cut
into parts of about 16 000 at block boundaries, descending into wrapper `div`/`section`s (the wrapper is cloned
around each part, its id kept on the first only). Parts keep the chapter's title; one that does not open with a heading
(`startsWithHeading`) is marked `continued`, so the pages run on without a break. Every part after the first carries
`joinDepth`, the number of wrappers it shares with the part before; exports undo the cut with `joinSplitChapters`. TOC targets and `data-unit` links
move to the part that holds their anchor, later units shift. Every book page lays out its whole unit as columns,
so a MOBI that is one 1.3 MB section made every page lay out the entire book; parts keep a page turn to one small
layout. Tests: `test/splitChapters.test.ts`.

## FB2 / FBZ (`fb2.ts`, `fb2Xml.ts`, `fb2Poems.ts`)

foliate-js `makeFB2` builds one section per top-level `<section>` of the first body and converts images (base64
`<binary>`) to `data:` URLs, so they show. `fb2.ts` adapts the book for `reflowBook`: `isExternal`, a per-section
`resolveHref` (so `#note` links across sections resolve), a promise-returning `getCover` (foliate returns `null`
without a cover), and notes bodies are kept as a last chapter (foliate marks them `linear: "no"`). FBZ (`.fbz`,
`.fb2.zip`) is a ZIP holding one `.fb2`, which is unzipped and opened the same way.

foliate parses the XML without looking for an error, and browsers then keep only the text before it. So `fb2Xml.ts`
decodes the file (byte order mark, then the declared encoding, then UTF-8) and parses it first. Only a file with a
parser error is repaired: bare `&`, stray `<` and `]]>`, tags that are not FB2 tags, HTML entities, control
characters, comments and an undeclared link prefix. If it still does not parse (a cut-off file, crossed tags), it is
refused as damaged, never opened in part.

foliate has no rule for a poem's `<title>` or a section's `<annotation>`, and copies verse as plain text. `fb2Poems.ts`
renames them on the parsed XML to elements foliate knows (`subtitle`, `cite`). A stanza with marks or links in it goes
through as subtitle lines, which `joinVerses` puts back into one paragraph with line breaks when the section loads.
foliate loses a picture's `alt` and `title` (it sets them on an element of a plain XML document), so `fb2Pictures.ts`
takes each picture out before it and puts its address and description back when the section loads.
Tests: `test/fb2.test.ts`.

## Comics: CBZ (`comic.ts`)

foliate-js `comic-book.js` was not used: its sections are bare `<img>` pages with no anchors and a TOC without
resolvable targets, which `reflowBook` cannot link. `openComic` builds the `ReflowBook` itself: images are natural-sorted
by path (`naturalCompare`; hidden files and `__MACOSX` skipped), each becomes one chapter holding
`<img class="pt-full-image">` with a blob URL (`css` makes it fill the page), the TOC lists the file names and the cover
is the first image. Chapter `text` is empty, so search finds nothing in a comic.
Printed to PDF, a comic is its pictures only (`reader.md`, "Export and convert").

## Plain text (`text.ts`, `txt.ts`)

`decodeText` reads a UTF-16 byte order mark, then strict UTF-8, then UTF-8 with a few broken bytes (`charset.ts`; only
those bytes are read as a Windows code page), then the charset an HTML page declares (`decodeHtml`), then windows-1250 or
windows-1252, whichever has more of its own accented letters. `splitText` cuts chapters at `Chapter N` / `Kapitola N` lines (up to 80 characters), a bare
`CHAPTER`, roman numerals alone on a line, and `#` markdown headings. Text with no heading is cut into chunks of about
50k characters at paragraph boundaries (an oversized paragraph is cut at line breaks). Paragraphs come from blank lines; in a text with
few of them `paragraphs.ts#separateParagraphs` makes each line a paragraph when lines are not wrapped, else each indent;
single newlines become `<br>` only in blocks whose lines are all short (poetry), otherwise a space. Everything is
HTML-escaped (`sectionHtml`). `txt.ts#textBook` turns the sections into a `ReflowBook` (`format: "txt"`). TXT and DOC files name no language, so
the book has none and an export says so instead of claiming English (`reader.md`, "Unknown language").

## HTML (`html.ts`)

One file is one book. The body goes through `sanitizeHtml` (styles are dropped), is cut into chapters at every `h1` /
`h2` with DOM ranges, ids are prefixed per chapter and `#` links are rewired to `data-unit` / `data-anchor` like in
`foliate.ts`. Before that `htmlBook.ts#keepPlaces` gives each `<a name>` an `id` and prefixes every place with `pt-`, so the
sanitizer keeps names such as `title`. The title is `<title>`, else the file name. A single file cannot reach its relative
images (only `data:` and `blob:` show). A page from an archive comes with its folder, and `archivePictures.ts` swaps each
`img` or SVG `image` found in the archive for a blob URL, revoked by `destroy()`: the path is read from the page's own
folder, `%` escapes are decoded and letter case is ignored.

## Archives: ZIP, RAR, CBR (`archive.ts`, `zip.ts`, `rar.ts`)

ZIP (fflate, `zip.ts#openZip`) and RAR (`node-unrar-js`, MIT, wasm loaded with a Vite `?url` import, `rar.ts`, a lazy
chunk) both produce `entries: Map<path, bytes>` and share `archive.ts#openArchive`. `.cbr` is a RAR and goes the same
way, so the book type is decided after listing the entries (a ZIP named `.cbz` skips this and is always a comic):

1. An e-book inside (`epub`, `mobi`, `azw3`, `azw`, `prc`, `fb2`, `pdf`, `djvu`, `djv`, `cbz`; the largest if several) is opened
   through `openBook`.
2. One main page (`mainPage`): the only HTML file, or the only `.txt` when there is no HTML, with more letters than all
   other `.txt` files together. HTML opens through `openHtml` with its pictures, TXT as in rule 4. Beside pictures the
   page needs 5,000 letters, or, for HTML, 50 letters a picture while it shows more than half of them. So a short note or
   a picture index in a comic does not count.
3. More than half the files are images → comic (`openComic`).
4. More than half are `.txt` / `.html` files → a page-per-file text book: pages are natural-sorted by path, and
   `text.ts#reflowOcrPages` joins the OCR lines: a line break inside a paragraph is a space, a line ending in `-` before a
   lowercase letter joins without the hyphen, a paragraph starts after a blank line, after a short (< 60% of the median
   line) sentence-ending line, or before a line opening with a dialogue dash or quote (`“ „ " – — » >> ,,`).
   Empty lines at the end of one file and the start of the next do not end a paragraph when the sentence runs on: the
   next file starts with a lowercase letter, or the last line is full and ends no sentence. A line in
   capitals, or a short line that stands alone there (a title, a footer, a chapter number), stays apart. A running
   head, the title printed at the top of each page, is taken out (`pageHeads.ts`). It is the first line, or the one
   beside a page number, with the same title on a page up to two pages away (`repeatedLines.ts`, shared with exports);
   marks and misread digits (`I5`) are ignored. The title must stand above a line that starts in lowercase somewhere in
   the book. A head with a number goes only when the number counts on with the pages. Heads without one need three pages,
   and the first stays, since it may be the chapter's title. `Chapter 3` always stays. In doubt a head stays. A page
   number on the first or last line of a page is dropped by the rule exports use (`pageNumbers.ts`, described in
   `reader.md`), so a year or a chapter number there stays. A file that holds two pages, with a
   number above and the next one below, is read as two halves. Here a Roman numeral that reads as a heading (`IV`) always
   stays, and so does every number when half the files are longer than 10,000 characters: those are chapters, not
   pages. A bare number alone between blank lines becomes a `# N`
   heading, and `Kapitola N` / roman numerals stay on their own line, so `splitText` makes chapters of them. HTML pages
   are reduced to their text first. Hidden files are ignored.
5. The first file is an image → comic.
6. Otherwise an error lists what was found (`3 × .xyz`).

The RAR wasm (~200 kB) is excluded from the workbox precache and cached at runtime (`cacheName: "wasm"`). A ZIP or
RAR with a password says so (`error.archiveLocked`, see below). The RAR and DjVu decoders are therefore needed online once:
when one cannot be loaded, `decoderUnavailable` asks for a connection (`error.needsConnection`), and the next try loads it
again without a reload.

## Files that do not open (`bookError.ts`)

`openBook` throws a `BookError`, whose message is translated and ready to show. The parsers under `src/book/` throw one
for every case the app can explain (unsupported, empty, copy-protected, password). Any other error from a parser means
a damaged or cut-off file: `openingError` logs it and throws `error.damaged` with the original as `cause`. So a new
message of our own must be a `BookError`, or the reader sees "damaged" instead.

A part of the app that cannot be loaded (a lazy chunk, the pdf.js worker) is not the file's fault: wrap
its promise in `loadPart`, which keeps the original message. Tests: `test/damagedFile.test.ts`, `test/pdfWorker.test.ts`.

## PDF (`src/book/pdf.ts`)

pdf.js 4.10.38, legacy build (same version as vymenne-listy). Units are pages. The outline becomes the TOC, with destinations
resolved to page indexes. `pageText(i)` extracts and caches page text for search.
`paragraphText(i)` is the same text with a blank line before each line that starts a paragraph on the page
(`pdfLines.ts`): one with a gap above it, more than 1.3 times the line spacing around it, or one indented after a finished
sentence, unless the line before it opens a list item or a numbered reference. A line that starts in lowercase, turned or vertical text, and the top of a column never count, and neither does an
indent in text written from right to left.

A PDF that needs a password goes through pdf.js's `onPassword` to the `askPassword(wrong)` given to `openBook`: `wrong` is
false for the first question and true after a wrong password; a rejected promise means the reader left. Without
`askPassword`, or after leaving, `openBook` throws the translated `pdf.encrypted`. PDFs inside a ZIP or RAR ask too.
Tests: `test/pdfPassword.test.ts`.

The React package opens a linked PDF while it still arrives (`open.ts#openArrivingPdf`, `remote/arrivingFile.ts`). One
download runs to the end, as for any link, and its bytes go to pdf.js as they come. pdf.js asks for the other places it
needs with `Range` requests of at least 16 KB, so the first page does not wait for the end of the file. This needs a direct
answer (not through the proxy) with `Accept-Ranges: bytes`, a `Content-Length` over 128 KB and no `Content-Encoding`. A
part that is refused, lost or from another version of the file (`ETag`, `Content-Range`) is ignored, since the download
brings the same bytes later, and after a refusal no more parts are asked for. If opening fails, the whole file is opened
the usual way, so the error texts are the same. A connection lost after the first page closes the book with
`error.interrupted`. Until the file is whole, `toc` is empty and broken text is not repaired: both read pages all over the
file. `PagedBook.complete` resolves when they are there; the reader (`useCompletedBook.ts`), exports and the page shapes of
the scroll view wait for it. Tests: `test/arrivingPdf.test.ts`, `test/arrivingBook.test.tsx`.

Chinese, Japanese and Korean PDFs may name a standard character map (`90ms-RKSJ-H`, `UniGB-UCS2-H`) instead of
carrying it, and an Identity-H font of an Adobe CJK collection without a ToUnicode map needs one too. Without the map
the text is missing on the page, in search and in exports. `scripts/character-maps.mjs` is a Vite plugin that serves
the maps of the installed `pdfjs-dist`, with their licence, at `/assets/cmaps-<version>/` in the build and on the dev
server. `main.tsx` passes that address as `pdfCharacterMaps`, and pdf.js fetches a map only when a font asks for it.
The maps are not precached: the service worker keeps each one once used (`cacheName: "character-maps"`), and the
version in the address replaces them with pdf.js. Tests: `test/characterMaps.test.ts`.

Both PDF and DjVu open as a `PagedBook` (`kind: "paged"`): `pageCount`, `toc`, `pageText(i)`, `pageAspect(i)` and
`renderPage(i, canvas, cssWidth, pixelRatio, signal)`. The views and the library thumbnail call it through
`reader/pageRender.ts#renderBookPage`, which applies the performance pixel ratio and aborts on `cancel()`.

PDF pages also have a selectable, transparent text layer: the optional `PagedBook.renderTextLayer(i, container,
cssWidth, signal)` runs pdf.js `TextLayer` into a `.textLayer` div next to the canvas (`pageSheet.ts#createPageSheet`
builds the canvas + layer wrapper, `pageInBox.ts#renderPageInBox` fills it for both views, rules in `reader/textLayer.css`). `--scale-factor` is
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
Both read the same repaired runs (`fixTextRuns`, which first moves an accent that starts a run to the letter before it on the same line),
so search offsets fit the text layer.
Tests: `test/textEncoding.test.ts`, `test/textLayerScale.test.ts`.

## DjVu (`src/book/djvu.ts`)

DjVu.js 0.5.4 by RussCoder, GPL-2.0+, is vendored unmodified at `public/vendor/djvu/djvu.js` (licence texts beside it).
It is never imported into the bundle: it stays a separate file, injected once as a `<script>` on the first DjVu
open (promise-cached) and used through the global `DjVu` (`src/types/djvu.d.ts`). It is excluded from the precache.
A `DjVu.Worker` holds the document. Pages are decoded and drawn one at a time through a queue (aborted renders
are skipped), scaled to `cssWidth × pixelRatio`. The size rules are in `pageRaster.ts`: no canvas is larger than 16
million pixels (older iPhones leave a larger one empty), so a decoded scan is copied in strips onto a canvas of the size
asked for, and only that copy is kept. A scan up to 4 million pixels is kept whole. Zooming in past the kept copy decodes
the page again. The pages drawn last are kept up to 24 million pixels together. Tests: `test/djvu.test.ts`. The page
aspect comes from the page info (`getWidth` / `getHeight`) without decoding the image. Search text is `getText()` and
the TOC is the NAVM bookmarks, with `#<page>` URLs mapped to page indexes (named targets get no link). Pages
rotated by a quarter turn (`getRotation`) report the aspect they are shown with. Files that are not a DjVu are rejected by the sniff.
