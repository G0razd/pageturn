# Library, PWA, SEO

- **Routing**: the hash, `#/` for the library, `#/read/<id>` for a book and `#/convert[?from=<ext>&to=<format>]` for the converter (`src/convert/`, see reader.md). `openFile` sets the route state
  together with the opened book, so the route effect never destroys a book that was just opened.
- **Library** (`library/store.ts`): idb-keyval, with metadata (`pageturn-library`) and file blobs
  (`pageturn-files`). The id comes from the file name and size. Progress is saved 600 ms after the position
  settles. When IndexedDB fails (private mode), the book still opens from memory.
- **Thumbnails**: the cover, or PDF page 1, drawn to a 240 px JPEG data URL.
- **Shelf** (`library/ContinueShelf.tsx`, `LibraryShelf.tsx`, `Shelf.tsx` shared parts, `BookCover.tsx`,
  `library.css`): the home screen shows a "Continue reading" row (the three latest unfinished books) and a "See all
  N books" link to `#/library`. `App.tsx` reads the hash into a `view` (`home` or `library`), so the browser back
  button works. The Library view lists every book as a cover grid (a shelf look on screens from 900 px) or a list,
  with search (title/author), sort (recent, title, author, progress), format chips built from the formats present
  and a count. Sort and layout persist in `localStorage` (`pageturn-shelf`). A book without a thumbnail gets a
  typographic cover coloured from its title. Skeletons show until the store has loaded (`loaded` prop); an empty
  store shows the how-to-add steps and the accepted formats. The rules are pure in `library/shelf.ts`; tests:
  `test/shelf.test.ts`. `ui/SiteFooter.tsx` (feature request, credit, source) closes both views.
- **PWA** (`vite.config.ts`): vite-plugin-pwa `generateSW` precaches the app, including the pdf.js worker, and
  caches Google Fonts and the sample book at runtime. `file_handlers` plus `launchQueue` (`pwa.ts`) let an
  installed app open every picker format from the OS (Open with).
- **File types and icons** (`src/fileTypes.ts`): one table drives the manifest, one `file_handlers` entry per
  type so each gets its own icon (`public/file-icons/<id>.{svg,png,ico}`, not precached). The OS picks the
  default app; Pageturn only becomes the default for a type that had none, so ZIP, TXT and HTML keep theirs.
  Chrome, Edge and Brave write each handler's Windows ProgID with an empty `DefaultIcon`, so those files show a
  blank icon; `public/windows/pageturn-file-icons.ps1` finds the Pageturn ProgIDs through each extension's
  `OpenWithProgids` (matched on `Application\ApplicationName`), downloads the `.ico` to
  `%LOCALAPPDATA%/Pageturn/file-icons` and fills `DefaultIcon` (`-Remove` clears it). Android and iOS have no
  web file handling. The guide is `public/install-ebook-app/`. Tests: `test/fileTypes.test.ts` keeps the picker
  list, the handlers, the icons and the script's table in step.
- **SEO**: `index.html` has the title, description, canonical, Open Graph and Twitter tags, JSON-LD
  `WebApplication` and a `noscript` summary. There are `robots.txt` and `sitemap.xml` in `public/`, and the
  landing page carries a feature list and FAQ.
- **Links** (`remote/fetchBook.ts`, `share/links.ts`): `/?url=<encoded link>` and `#/open?url=...` both open a book
  (the hash form wins), with optional `at=<unit>.<0-1000>` to restore the position and `embed=1`. `App.tsx`
  fetches through `fetchBook` (direct `fetch` first, `/api/fetch?url=` after a network or CORS failure), shows
  bytes loaded in the busy status, and passes the blob to `openFile`. After a normal open the query string is
  replaced by `#/read/<id>`. The library keeps `sourceUrl` in `LibraryEntry`. Errors name the cause: not found,
  refused, over 100 MB, a web page instead of a book, interrupted.
- **Proxy** (`api/fetch.ts`, Vercel Edge, GET only): validation lives in `remote/allowedUrl.ts`. Only
  http/https, no credentials, no `localhost`, single-label, `.local`, `.localhost`, `.internal` hosts, and no
  private, loopback, link-local, CGNAT or multicast IPv4/IPv6 literals (IPv4-mapped IPv6 included). Redirects are
  followed manually, at most 5, each hop re-checked. The body is streamed with a 100 MB cap (Content-Length check
  plus a counting `TransformStream`, which resets the connection past the cap). Content-Type, Content-Length and
  Content-Disposition pass through; `Access-Control-Allow-Origin: *`, `Cache-Control: public, max-age=3600`.
  Hosts that resolve to private addresses cannot be detected on the edge. Tests: `test/remote.test.ts`.
- **Share** (`share/ShareMenu.tsx`): in the reader top bar. With a `sourceUrl` it offers Copy link (with `at=`),
  Share… (`navigator.share`) and an iframe embed code; a local file only gets a note that it cannot be shared.
  Tests: `test/share.test.ts`.
- **Embed** (`embed=1`): no library, back button or install prompt, no IndexedDB writes, no progress saving. The
  top bar is compact and the share menu is replaced by an "Open in Pageturn" link. `vercel.json` sets no framing
  header.
- **Privacy**: files are parsed in the browser and never uploaded. The one exception is the user tapping Define or
  Explain on a selection (see `reader.md`): the selected word or phrase is sent to Wiktionary, Wikipedia or the Free
  Dictionary API, and only then.

## SEO pages

- Static, pre-rendered HTML pages in `public/<slug>/index.html` (copied as-is into `dist`, so they need no JS):
  `mobi-reader`, `epub-reader`, `azw3-reader`, `pdf-reader`, `djvu-reader`, `fb2-reader`, `cbz-cbr-comic-reader`,
  `how-to-open-mobi-files`, `embed-ebook-reader`, `about`. Shared styling is `public/seo.css` (the app's palette,
  light and dark). Each page has a unique title and description, canonical, Open Graph/Twitter tags, FAQPage and
  SoftwareApplication JSON-LD, an "Open a ... file" button to `/`, related links and a shared footer nav.
- `vercel.json` has no rewrites, so Vercel serves `/<slug>/` from its own file. In `vite.config.ts` the slugs are in
  `SEO_PAGE_PATH` (`navigateFallbackDenylist`) so an installed PWA does not answer them with the SPA, and
  `globIgnores` keeps the pages and `seo.css` out of the precache.
- A new page needs its folder, a `sitemap.xml` entry, a footer link in every page and its slug in `SEO_PAGE_PATH`.
  Tests: `test/seoPages.test.ts`.
- Converter landing pages: the hub `convert` and 29 pair pages `<from>-to-<to>` (`mobi-to-epub`, `pdf-to-txt`, ...) are generated, not hand-edited. Content is `scripts/converter-pages.json`; `pnpm seo:converter` (`scripts/converter-pages.mjs`) writes the pages, the `sitemap.xml` entries and the "E-book converter" footer link of the older pages, formatted with prettier so a rerun changes nothing. `SEO_PAGE_PATH` matches `convert` and any `-to-` slug. Each pair's call to action is `/#/convert?from=<from>&to=<to>`. Tests: `test/converterPages.test.ts`.

## Languages

The UI speaks 19 languages: en, cs, sk, de, fr, es, it, pt (Brazilian wording), pl, nl, uk, ru, tr, ar (right to
left), hi, ja, ko, zh (Simplified) and id. There is no i18n dependency; the code is in `src/i18n/`.

- **Catalogue**: `messages/en.ts` is the source of truth, flat dotted keys (`shelf.bookCount`). Every other
  language is a `Messages` object in `messages/<code>.ts`; a missing key fails `tsc`. A plural entry is an object
  (`one`, `few`, `many`, `other`...) chosen with `Intl.PluralRules` from the `count` parameter. `{name}` is replaced
  from the params; numbers go through `Intl.NumberFormat`. Arabic uses Latin digits.
- **Rich text** is split into key pairs around the markup (`home.titleStart` / `home.titleEnd`), never HTML in a message.
- **Locale**: `detectLocale(navigator.languages, stored)` in `locales.ts` takes the stored choice
  (`pageturn-locale`), else the first supported browser language, else English. `I18nProvider` persists it and sets
  `<html lang>` and `dir`. Components call `useT()`; non-React code (errors in `book/*` and `remote/*`) uses the
  module-level `t()` from `translate.ts`, which follows the provider.
- **Switcher**: a globe select with native names in the home and library header, and a row in the reader settings
  Theme tab.
- **RTL**: `html[dir="rtl"]` keeps the page stage, bottom bar and hero art left to right so the book and pager
  do not mirror; book pages keep the book's own direction. Book content is never translated.
- **Not translated**: the static pages in `public/` (SEO), product and format names, units (kB, MB, px).
- **Add a language**: add `{ code, name, dir }` to `LOCALES`, create `messages/<code>.ts` typed `Messages`,
  register it in `messages/index.ts`. `test/i18n.test.ts` checks every key, its placeholders and plural forms.
