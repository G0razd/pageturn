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
