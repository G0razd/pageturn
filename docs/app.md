# Library, PWA, SEO

- **Start and routing**: the hash, `#/home` for the landing page, `#/library` for the library, `#/read/<id>` for a book and `#/convert[?from=<ext>&to=<format>]` for the converter (`src/convert/`, see reader.md). `openFile` sets the route state
  together with the opened book, so the route effect never destroys a book that was just opened.
  `/` and `#/` are the app's start: `library/start.ts#startView` sends a first visit to the landing page and a
  returning reader (a non-empty library, or the `pageturn-returning` flag set on the first successful open) to the
  Library view, so an installed PWA and the browser both behave like an app. The library then shows "Continue
  reading" (latest first) above the full shelf. The landing page stays one click away ("About Pageturn" in the
  library header, `#/home`). Deep links win: `#/read/`, `#/convert`, `#/open?url=`, `?url=` and `launchQueue` files
  render before the start view (`isDeepLink`). Tests: `test/start.test.ts`.
- **Back button** (`library/bookHistory.ts`): a book is one history entry, added by `enterBook` and left by `leaveBook`;
  never set `location.hash` to a book or on the way out of one. `enterBook` keeps a mark in the entry's `history.state`
  (how many books lie over each other, and whether the shelf is below them), so it survives a reload. `wayOut` reads it:
  from the shelf, the arrow goes back in the history; from a link, a bookmark, the landing page or the converter, the
  book's entry is replaced by the library. A book that fails to open leaves the same way, so Back never returns to a
  closed or deleted book; its message goes away with the next move. Both ways fire `hashchange`, which the update check needs.
  Tests: `test/bookHistory.test.ts`, `test/backButton.test.tsx`.
- **Opening a file or a link** (`remote/useOpening.ts`): each open, a shelf book included, is one `run` with its own `AbortController`. Cancel
  on the opening screen, a hash change (browser Back) and a newer open all abort it; an aborted open shows no error and
  never opens its book later. Cancel goes back to the view the reader came from, and to `#/library` for a launch link,
  whose address is replaced so a reload does not start the download again. An embed has no Cancel. Cancel over
  an open book returns to the page it was on. So does an open that fails: the error is shown over that book (the
  Reader's `problem`) until it is closed, and never follows the reader to the library. The Reader unmounts meanwhile, so
  `useTextRules` puts the unruled text back on unmount and the rules are applied once.
  Tests: `test/{appOpening,failedOpen}.test.tsx`.
- **Password question** (`ui/usePasswordQuestion.ts`, `ui/PasswordForm.tsx`): `openBook` takes an optional `askPassword`,
  and the app, the converter and the React package show the same form. The password is held in memory only until pdf.js
  has it and is never saved, so a book from the shelf asks again. Leaving the question counts as Cancel. The shelf
  shows no picture of its first page, because the cover would be readable without the password; the title and author stay.
- **Splash** (`ui/Splash.tsx`, styles inline in `index.html`): `index.html` ships the same splash markup inside
  `#root`, so there is no blank flash before JS loads; React keeps it until the library store has loaded and at
  least 650 ms since navigation start (`splashRemaining`), with no minimum under reduced motion or for a deep link.
  The Pageturn logo's orange page turns back and forth; light and dark follow `prefers-color-scheme`.
- **Home hero** (`library/HeroBook.tsx`, `HeroLiveBook.tsx`, rules in `library/hero.ts`, `test/hero.test.ts`): a
  live mini book of the Alice sample that the visitor can turn on the landing page (corner curl, drag, clicks on the
  page edges, arrow buttons under it, swipes), drawn by the reader's own `FlipBook` with no reader chrome. It starts
  closed on its cover (centred: the spread is shifted by a quarter until the first turn) and floats gently while
  idle (paused on hover, off under reduced motion). A spread in the desktop hero column, one page in a portrait
  stage under 820 px. The page first paints the static CSS 3D cover (`public/samples/alice-in-wonderland-cover.jpg`,
  280x400) in the same box; once the
  visitor points at the book or presses "Next page" it fetches the 1.9 MB sample and dynamically imports
  `HeroLiveBook`, which opens and paginates the book and fades in over the cover, so nothing moves. The book is a
  miniature of the real one: it is laid out at a fixed full reader page (`heroGeometry`, the reader's `pageGeometry`
  at 1100x760 for a spread or 620x760 for one page, default typography, running heads, case, edges and floor
  shadow), framed with a 30 px margin (`heroFrame`), and scaled down to the stage with a CSS transform (`heroScale`,
  refit by `useElementSize`'s ResizeObserver). The paginator measures in the unscaled stage, because its heading
  positions come from `getBoundingClientRect`; the engine maps pointers through bounding rects, so drag and curl work
  under the scale. The stage's aspect ratio (1124/820, 592/820 under 820 px) and the static cover's box match the
  frame and the closed cover.
  `heroGoesLive` keeps the static cover on a slow device or Save-Data (`classifyDevice`, reduced motion does not
  count) and when the parse fails; a failed download keeps the buttons and the next press tries again. "Open in reader" (`home.openInReader`) opens the sample in the full
  reader through `onSample`: with the downloaded blob (no second download) at `heroLocation` (the middle of the page
  the visitor turned to, the start on the cover, the last text page from the end page), else by downloading it. The
  hero is only rendered on the landing page, so returning readers (library view) never load it. Unmount destroys
  the book, the paginator and the engine.
- **Formats line**: the landing page and the empty shelf name format families (`home.formatGroups`); the full
  extension list sits behind an "All formats" disclosure (landing) or a tooltip (empty shelf).
- **Free books** (`catalog/freeBooks.ts`, `catalog/FreeShelf.tsx`): a "Free books in <language>" shelf under the
  Library view, 4-8 public-domain Project Gutenberg EPUBs per UI language (`cache/epub/<id>/pg<id>-images-3.epub`,
  covers `pg<id>.cover.medium.jpg`). The list is data: `catalog/books/<lang>.json` (one file per language, named
  after a `LOCALES` code; `{ "books": [{ id, source, title, author, language, url, cover, year?, subjects? }] }`,
  shelf order = file order), described by `catalog/books/schema.json` and loaded with an eager `import.meta.glob`
  (the whole list is a few kB). `test/freeBooks.test.ts` checks every file against the schema, unique ids and URLs,
  and the language of each book. `freeBooksFor(locale)` falls back to English for a language with fewer than 4
  (sk, uk, ru, tr, ar, hi, ko, id). A click opens the book through `openRemote` (Gutenberg sends no CORS header, so
  it goes through `/api/fetch`) and saves it with its `sourceUrl`; a book already saved from that URL opens from the
  library instead. "Hide" collapses the shelf to a "Show free books" button, remembered in `localStorage`
  (`pageturn-free-books-hidden`).
  Language chips (`catalog/LanguageChips.tsx`) choose which languages the shelf shows: "+ Add language" lists every
  language with a data file (native name, book count), each chip has a close button while more than one is shown,
  and two or more languages are grouped under their native names, the UI language first. The rules are pure
  functions in `catalog/shelfLanguages.ts`; the choice is saved as a JSON array in `localStorage`
  (`pageturn-free-books-languages`). Without a saved choice, or when the choice is back to the default single
  language, nothing is stored and the shelf follows the UI language as above.
  Every entry was checked (EPUB, cover and the live proxy all 200) before it was added; a new one needs the same
  check: `pnpm check:free-books [lang] [--no-proxy]`
  (`scripts/check-free-books.mjs`) fetches the first bytes of each EPUB (must be a ZIP) and cover (must be an
  image) and the EPUB through the live proxy, and exits 1 on any dead link. Tests: `test/freeBooks.test.ts`,
  `test/shelfLanguages.test.ts`.
- **Library** (`library/store.ts`): idb-keyval, with metadata (`pageturn-library`) and file blobs
  (`pageturn-files`). The id (`entryId.ts`) comes from the file name and size; a
  name with letters outside plain Latin also gets a hash of the whole name, and a book saved under its older id is
  still found. Progress is saved 600 ms after the position
  settles. A save carries the place this tab last knew (`placeKeeper.ts`). When another tab has stored a different one,
  nothing is written and the reader goes to the newer place; the same check runs when a tab comes to the front. Places
  are compared, not times, so a second tab that only opened the book changes nothing. Tests: `test/placeKeeper.test.ts`.
  The number of text parts (`units`) is stored with the place. When an update cuts the book into another number of
  parts, `placeInBook.ts` finds the place again from the share read (`fraction`) and the length of the parts.
  When IndexedDB fails (full
  storage, private mode), the book still opens from memory and says that it is not kept (see shelf-safety.md).
- **Thumbnails**: the cover, or PDF page 1, drawn to a 240 px JPEG data URL.
- **Shelf** (`library/ContinueShelf.tsx`, `LibraryShelf.tsx`, `Shelf.tsx` shared parts, `BookCover.tsx`,
  `library.css`): the landing page shows a "Continue reading" row (the three latest unfinished books) and a "See all
  N books" link to `#/library`. `App.tsx` turns the hash into a `view` with `startView`, so the browser back
  button works. The Library view lists every book as a cover grid (a shelf look on screens from 900 px) or a list,
  with search (title/author), sort (recent, title, author, progress), format chips built from the formats present
  and a count. Sort and layout persist in `localStorage` (`pageturn-shelf`). A book without a thumbnail gets a
  typographic cover coloured from its title. Skeletons show until the store has loaded (`loaded` prop); an empty
  store shows the how-to-add steps and the accepted formats. The rules are pure in `library/shelf.ts`; tests:
  `test/shelf.test.ts`. `ui/SiteFooter.tsx` (feature request, credit, source) closes both views.
- **PWA** (`vite.config.ts`): vite-plugin-pwa `generateSW` precaches the app, including the pdf.js worker, and
  caches Google Fonts, the RAR and DjVu decoders, the sample book and the PDF character maps a book needed at runtime.
  The fonts stylesheet and its `preconnect` in `index.html` need `crossorigin`: without it the service worker gets an
  answer it cannot read and does not store it. On a first visit the page loads before there is a service worker, so it takes
  over the open page (`clientsClaim`) and `fontCache.ts` asks for the stylesheet, Inter and Literata (upright and
  italic, for the letters on the page) once more. Letters of another script are stored when a book first needs them.
  Tests: `test/fontCache.test.ts`.
  `file_handlers` plus `launchQueue` (`pwa.ts`) let an installed app open every picker format from the OS (Open with). The running app also gets a clicked share link
  there: `launch_handler` only focuses the window, so `onLaunch` reads the link from `targetURL` (this site only,
  never as an embed). The browser also
  hands over the address the app was started with, but nothing on a reload (measured in Chromium), so only that first
  copy is skipped. Tests: `test/{appLinks,share}.test.*`. A new version never reloads an open book
  (`registerType: "prompt"`, `src/pwaUpdate.ts`, `test/pwaUpdate.test.ts`): it waits until the reader comes back to the
  library. Hiding the app does not trigger it, because on a phone the file picker hides it too. The new version reloads
  every open tab, so a tab with a book, an opening or the converter holds a Web Lock (`holdInUse` in `App.tsx`) and the
  update waits until no tab has one. The browser frees the lock of a closed or crashed tab, and no tab has to answer.
- **File types and icons** (`src/fileTypes.ts`): one table drives the manifest, one `file_handlers` entry per
  type so each gets its own icon (`public/file-icons/<id>.{svg,png,ico}`, not precached). The OS picks the
  default app; Pageturn only becomes the default for a type that had none, so Word documents, ZIP, RAR, TXT and HTML keep theirs (Pageturn is only offered under Open with: nothing in the manifest claims a default, and the icon script only fills Pageturn's own ProgIDs, never an extension's default value or UserChoice).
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
  bytes loaded in the busy status, and passes the blob to `openFile`. The link leaves the address when a book opens,
  before `#/read/<id>` is added, so browser Back and a later reload do not open it again. After a failed download it
  leaves 3 seconds later: Safari fails a running download when the page reloads, and that reload must still find the
  link. An embed keeps its address, and a `#/read/<id>` address wins over `?url=`. A link whose `url` is present but is not
  http(s), such as one without `https://` or `javascript:`, comes out of `parseLaunchParams` with `url: null`: nothing is
  fetched and `error.invalidLink` is shown, on the start view (the landing page scrolls to it) or in the small frame of an embed. The library keeps
  `sourceUrl` in `LibraryEntry`. A link always downloads first, so a newer file at the address is seen; when that fails,
  `remote/freshOrStored.ts` opens the book the library holds from the same address (`library/storedCopy.ts`, compared with
  `isSameAddress`), except in an embed, which never reads the library. Errors name the cause: not found,
  refused, over 100 MB, a web page instead of a book, interrupted.
- **Proxy** (`api/fetch.ts`, Vercel Edge, GET only): it serves only the app itself (`remote/proxyAccess.ts`). A
  request whose `Sec-Fetch-Site` header is present and is not `same-origin` gets 403 and nothing is downloaded, so
  another website cannot use it from a browser that sends the header, and its address opened in a tab does not download either. A request without the
  header passes: browsers from before the header (Safari below 16.4) and scripts such as `check:free-books` do not
  send it. An embed calls the proxy from Pageturn's own origin, so it works on any site; an iframe with
  `sandbox` needs `allow-same-origin`, or the browser marks its requests as coming from another site. The proxy also refuses its
  own host and every `pageturn-ebook-reader*.vercel.app` deployment. The link's validation lives in `remote/allowedUrl.ts`. Only
  http/https, no credentials, no `localhost`, single-label, `.local`, `.localhost`, `.internal` hosts, and no
  private, loopback, link-local, CGNAT or multicast IPv4/IPv6 literals (IPv4-mapped IPv6 included). Known pirate
  libraries are refused whatever the domain ending: a host label that is a name in `PIRATE_LIBRARY_NAMES` or starts
  with that name and a hyphen (`zlibrary-global.se`), or a host in `PIRATE_LIBRARY_DOMAINS`; add a new mirror there. Redirects are
  followed manually, at most 5, each hop re-checked. The body is streamed with a 100 MB cap (Content-Length check
  plus a counting `TransformStream`, which resets the connection past the cap). Content-Type and
  Content-Length pass through, with `Cache-Control: public, max-age=3600` and no `Access-Control-Allow-Origin`. Every answer,
  errors included, is a download and never a page: `Content-Disposition: attachment` with the host's file name,
  `Content-Security-Policy: sandbox; default-src 'none'` and `X-Content-Type-Options: nosniff`.
  Hosts that resolve to private addresses cannot be detected on the edge. Tests: `test/{remote,fetchProxy}.test.ts`.
- **Share** (`share/ShareMenu.tsx`): in the reader top bar. With a `sourceUrl` it offers Copy link (with `at=`),
  Share… (`navigator.share`) and an iframe embed code (`allow="fullscreen; clipboard-write"`); a local file only gets a note that it cannot be shared.
  Tests: `test/share.test.ts`.
- **Embed** (`embed=1`): no library, back button or install prompt, no IndexedDB writes, no progress saving. The
  top bar is compact and the share menu is replaced by an "Open in Pageturn" link. `vercel.json` sets no framing
  header.
- **Privacy**: files are parsed in the browser and never uploaded. The one exception is the user tapping Define or
  Explain on a selection (see `reader.md`): the selected word or phrase is sent to Wiktionary, Wikipedia or the Free
  Dictionary API, and only then. Opening, converting or exporting a book contacts no address written inside it: remote
  pictures, sound, video, fonts and backgrounds are left out (`formats.md`, step 5). A link works when the reader clicks it.

## SEO pages

- Static HTML pages in `public/`, copied as-is into `dist`, so they need no JS. **All of them are generated, never
  hand-edited**, and formatted with prettier so a rerun changes nothing:

  | Pages                                   | Command              | Content                                                                    |
  | --------------------------------------- | -------------------- | -------------------------------------------------------------------------- |
  | 11 guides (`mobi-reader`, `about`, ...) | `pnpm seo:guides`    | `scripts/guides.json`, `scripts/guides/<lang>/` (`meta.json`, `<id>.html`) |
  | Hub `convert` and 29 `<from>-to-<to>`   | `pnpm seo:converter` | `scripts/converter-pages.json` (English), `converter-pages.<lang>.json`    |
  | Blog                                    | `pnpm seo:blog`      | `scripts/blog-posts.json`, `scripts/blog/<lang>/`                          |

- The three generators share `scripts/site-data.mjs` (what exists, in which language, at which path),
  `scripts/site-html.mjs` (head, header, footer, FAQ, breadcrumbs, JSON-LD) and `scripts/sitemap.mjs`, which writes the
  whole `sitemap.xml` with real `lastmod` dates. A changed title, path or footer label needs all three commands.
- **Languages**: guides and converter pages exist in English at the root and in Czech under `/cs/` with Czech slugs. A
  language is built once `scripts/guides/<lang>/meta.json` exists; it then needs all 11 guides and
  `converter-pages.<lang>.json` with all pairs. Texts link the English path (`/mobi-reader/`); the generator turns it
  into the page's own language. Add the language to `src/ui/siteLinks.ts`, which gives the app's footer its links.
- `updated` in `guides.json` and `converter-pages.json`, and a post's `updated` in `blog-posts.json`, set `dateModified`
  and `lastmod`: change it when the text changes. A claim about the app is tried in the app before it is written.
- Shared styling is `public/seo.css` (the app's palette, light and dark). `public/404.html` answers unknown addresses
  (`noindex`). `vercel.json` has no rewrites, so Vercel serves each folder from its own file. In `vite.config.ts`,
  `SEO_PAGE_PATH` (`navigateFallbackDenylist`) keeps an installed PWA from answering these paths with the app; it
  matches the English slugs, any `-to-` slug, `blog` and everything under a two-letter language folder. `globIgnores`
  keeps the pages, `404.html` and `seo.css` out of the precache.
- Each pair's call to action is `/#/convert?from=<from>&to=<to>`. Tests: `test/seoPages.test.ts` (guides, Czech pages,
  app footer links), `test/converterPages.test.ts`.
- **Blog**: static, generated articles. English lives at `/blog/` and `/blog/<slug>/`, every other language at
  `/<lang>/blog/` and `/<lang>/blog/<localized slug>/` (`SEO_PAGE_PATH` matches `blog` and `<xx>/blog`; `globIgnores`
  keeps `blog/**` and `*/blog/**` out of the precache). `pnpm seo:blog` (`scripts/blog-pages.mjs`) writes the pages,
  formatted with prettier so a rerun changes nothing; it deletes and rewrites every `blog` folder, so never hand-edit `public/**/blog/`.
  - `scripts/blog-posts.json` is shared and language-free: the 19 app languages (`code`, `name`, `dir`, same as
    `src/i18n/locales.ts`) and per post its `id` (the English slug), `date`, `related` post ids, `guides` (hrefs of
    static pages) and `cta` (an app link: `/`, `/#/convert?...` or `/?url=...`). Posts are listed newest first, ties
    in file order.
  - Each language is one folder, `scripts/blog/<lang>/`, owned by whoever translates it: `meta.json` (`ui` template
    strings, `minRead` with `{n}`; `blog` index texts; `guides` labels by href; `posts` by id with `slug`, `title` <
    60, `description` < 155, `summary`, `ctaLabel`, `ctaText`) and one body fragment per post, `<id>.html`, starting
    at `h2`. Inside a body, link another post as `href="post:<id>"`; the generator points it at that post in the same
    language, or in English when it is not translated. A language without `meta.json` is not built; a post missing
    from `meta.json` or without its `.html` is not built in that language and gets no hreflang or switcher link.
  - Every page has `<html lang>` (`dir="rtl"` for Arabic), canonical, hreflang alternates for each existing
    translation plus `x-default` (English), a language switcher, breadcrumbs, `BlogPosting` (`Blog` on the index)
    and `BreadcrumbList` JSON-LD, two calls to action into the app and the header's "Open the reader" button. The
    footer and the guide links are Czech on Czech pages and English on the rest.
  - All 19 app languages have the first 11 posts; `send-epub-to-kindle` and `open-epub-files` are English and Czech
    only, and the test fails on any other gap. The app footer's "Blog" link opens
    the reader's own language (`blogHref` and `BLOG_LOCALES` in `src/ui/SiteFooter.tsx`, `test/siteFooter.test.ts`).
  - Tests: `test/blogPages.test.ts`. A new language: add `scripts/blog/<lang>/`, run `pnpm seo:blog`, add the code to
    `BLOG_LOCALES`, run the tests.

## Deployment

A push to `main` deploys production on Vercel. A push to any other branch deploys nothing (`git.deploymentEnabled` in
`vercel.json`), because previews count towards the account's daily deployment limit. When a branch needs a preview, run
`vercel deploy` from its checkout (once linked with `vercel link`); it prints the preview URL.

## Feature flags and visit counts

Production has `VITE_VISIT_COUNTER=on` and `VITE_SUPPORT_PAGE=on` since 2026-12-23 (the maintainer's yes), with Web
Analytics enabled; the support page still shows the placeholder account and its test banner.

Flags are build-time environment variables, on only for the exact value `on` (`features/flags.ts#featureOn`). Set
them in the Vercel project (Settings → Environment Variables), for Production only after the maintainer's yes, or for
one hand-made preview to show a PR:
`vercel deploy --build-env VITE_SUPPORT_PAGE=on --env VITE_SUPPORT_PAGE=on`. With a flag off its code is not in the
build at all.

- `VITE_VISIT_COUNTER=on` adds Vercel Web Analytics to the app page (`index.html`, the landing page and the reader)
  through the `pageturn-visit-counter` plugin in `vite.config.ts` (`features/visitCounter.ts#withVisitCounter`). It sets
  no cookies and stores no personal data; it counts page views and unique visitors per day from a hashed request. The
  address is reported without its query and hash, so the link of an opened book never reaches the counter.
  A book embedded on another site (`embed=1`, read the same way as in `share/links.ts#parseLaunchParams`) is not
  counted, because its visitors came to the other site. The
  static guide and blog pages are not counted; their readers are counted once they open the app. The project's Web
  Analytics must be enabled once (Vercel → `pageturn-ebook-reader` → Analytics → Enable), and the numbers are read
  there. Tests: `test/features.test.ts`.
- `VITE_SUPPORT_PAGE=on` builds a test support page at `/support/` (`support/index.html`, a second Vite entry added in
  `vite.config.ts` only when the flag is on, `noindex`, script in `src/support/main.ts`) and shows a "Support
  Pageturn" link in the app footer. The page walks a visitor through a placeholder payment (`support/payment.ts`:
  amounts, the fake account `CZ00 0000 0000 0000 0000 0000`, a variable symbol, the QR-payment text with a Copy
  button; no QR image, no money moves) and a "sync across devices is coming" email sign-up (`support/signup.ts`:
  `signupError` and `handleSignup`, with no imports, because Vercel type-checks what `api/` imports and a `.ts`
  import there fails the deploy). The sign-up posts to the edge function `api/sync-signup.ts`, which reads
  `VITE_SUPPORT_PAGE` at request time and keeps addresses in an in-memory set (the test store), so they live only in
  that preview instance and are lost on redeploy. Make a preview with the flag on (above) to see it; on the live site
  there is no `/support/` and the endpoint answers 404 and stores nothing. Tests: `test/support.test.ts`.
- `VITE_SIGN_UPS_URL=<address of the accounts service>` sends the support page's sign-up to a real list
  (`support/signupList.ts`) instead of the test store, and says who keeps the address. Needs `VITE_OPERATOR_NAME` and
  `VITE_OPERATOR_EMAIL`. Once `VITE_SYNC_URL` is set the page offers sync itself in place of the form.
- `VITE_SYNC_URL=<address>` turns on accounts and sync ([sync.md](sync.md)). It holds the address of the accounts service
  instead of `on`, and is set nowhere yet.

## Languages

The UI speaks 19 languages: en, cs, sk, de, fr, es, it, pt (Brazilian wording), pl, nl, uk, ru, tr, ar (right to
left), hi, ja, ko, zh (Simplified) and id. There is no i18n dependency; the code is in `src/i18n/`.

- **Catalogue**: `messages/en.ts` is the source of truth, flat dotted keys (`shelf.bookCount`). Every other
  language is a `Messages` object in `messages/<code>.ts`; a missing key fails `tsc`. A plural entry is an object
  (`one`, `few`, `many`, `other`...) chosen with `Intl.PluralRules` from the `count` parameter. `{name}` is replaced
  from the params; numbers go through `Intl.NumberFormat`. Arabic uses Latin digits.
- **Rich text** is split into key pairs around the markup (`home.titleStart` / `home.titleEnd`), never HTML in a message.
- **Locale**: `detectLocale(navigator.languages, stored)` in `locales.ts` takes the stored choice
  (`pageturn-locale`), else the first supported browser language, else English. `I18nProvider` persists it, and
  `useDocumentLocale` in `App.tsx` sets `<html lang>` and `dir`. Components call `useT()`; non-React code (errors in
  `book/*` and `remote/*`) uses the module-level `t()` from `translate.ts`, which follows the provider.
  The app waits up to two seconds for that language's file (`main.tsx`), then starts in English and changes when the
  file arrives. A language that cannot be loaded leaves the page in the language it is in, and the choice is stored
  only once it is loaded (`test/i18nProvider.test.tsx`).
- **Switcher**: a globe select with native names in the home and library header, and a row in the reader settings
  Theme tab.
- **RTL**: `dir="rtl"` keeps the page stage, bottom bar and hero art left to right so the book and pager
  do not mirror; book pages keep the book's own direction. Book content is never translated.
- **Not translated**: the static pages in `public/` (SEO), product and format names, units (kB, MB, px).
- **Add a language**: add `{ code, name, dir }` to `LOCALES`, create `messages/<code>.ts` typed `Messages`,
  register it in `LOADERS` in `messages/index.ts` (each language loads on its own) and in `messages/all.ts` (tests). `test/i18n.test.ts` checks every key, its placeholders and plural forms.
  The full steps are in `CONTRIBUTING.md` (Add a language); translator notes (tone, placeholders, plurals, RTL, what
  not to translate) in `src/i18n/messages/README.md`. `pnpm i18n:status [code]` (`scripts/i18n-status.mjs`) prints
  per locale the keys missing, still identical to English and extra; it exits 1 on missing or extra keys.
