# Library, PWA, SEO

- **Routing**: the hash, `#/` for the library and `#/read/<id>` for a book. `openFile` sets the route state
  together with the opened book, so the route effect never destroys a book that was just opened.
- **Library** (`library/store.ts`): idb-keyval, with metadata (`pageturn-library`) and file blobs
  (`pageturn-files`). The id comes from the file name and size. Progress is saved 600 ms after the position
  settles. When IndexedDB fails (private mode), the book still opens from memory.
- **Thumbnails**: the cover, or PDF page 1, drawn to a 240 px JPEG data URL.
- **PWA** (`vite.config.ts`): vite-plugin-pwa `generateSW` precaches the app, including the pdf.js worker, and
  caches Google Fonts and the sample book at runtime. `file_handlers` plus `launchQueue` (`pwa.ts`) let an
  installed app open `.mobi`/`.azw3`/`.epub`/`.pdf` from the OS.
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
