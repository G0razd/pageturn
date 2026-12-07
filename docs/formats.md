# Opening books

`openBook(file, name)` (`src/book/open.ts`) sniffs the bytes, not the extension: `%PDF-` → PDF, `BOOKMOBI` at
offset 60 → MOBI (`.azw3` by name → `azw3`), a ZIP whose first entry is `mimetype` = `application/epub+zip` (or a
`.epub` name) → EPUB. The format modules are lazy-loaded chunks.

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

## PDF (`src/book/pdf.ts`)

pdf.js 4.10.38 (same version as vymenne-listy). Units are pages. The outline becomes the TOC, with destinations
resolved to page indexes. `pageText(i)` extracts and caches page text for search.
