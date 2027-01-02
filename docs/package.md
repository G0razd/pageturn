# React package (`pageturn-reader`)

`src/package/` wraps the reader as a React component for other apps. `package/` holds its manifest and README, and
`pnpm build:package` writes the build to `package/dist` (git-ignored). The app does not use the wrapper: `App.tsx`
renders `Reader` directly.

## Use

```tsx
import { BUILT_IN_PLUGINS, PageturnReader } from "pageturn-reader";
import "pageturn-reader/style.css";

<PageturnReader
  file={file}
  bookId="alice"
  initialLocation={saved}
  locale="en"
  settings={{ theme: "sepia" }}
  plugins={[...BUILT_IN_PLUGINS, highlighterPlugin]}
  onProgress={(location, fraction) => save(location, fraction)}
/>;
```

The reader fills its parent, so the parent needs a height. `examples/react` is a whole app with a plugin.

| Prop                  | Meaning                                                                                                                                                                                                                                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `file`, `url`, `book` | What to read: a `File` or `Blob`, an `http(s)` link (relative ones too), or a book from `openBook`. The reader closes what it opened; a `book` you pass stays yours to `destroy()`.                                                                                                                                    |
| `fileName`            | The name when the file has none. Some formats are recognised by their extension.                                                                                                                                                                                                                                       |
| `proxy`               | `(url) => string`, tried when the browser may not download `url` directly (CORS). There is none by default.                                                                                                                                                                                                            |
| `bookId`              | Your id for the book. Fix text rules saved for "this book" need it.                                                                                                                                                                                                                                                    |
| `title`               | The title to show instead of the one in the file, as you wrote it: in the top bar, on the pages and in exports. `onOpen` still gets the book with its own title.                                                                                                                                                       |
| `initialLocation`     | Where to open, `{ unit, progress }`, read once per book.                                                                                                                                                                                                                                                               |
| `onProgress`          | `(location, fraction)`, a moment after the reader moves and when it closes.                                                                                                                                                                                                                                            |
| `plugins`             | The full list, [plugins.md](plugins.md). The default is `BUILT_IN_PLUGINS`: search, Define/Explain, text fix notice.                                                                                                                                                                                                   |
| `locale`              | One of the 19 UI languages. Without it the browser's language is used and the reader can change it in the settings.                                                                                                                                                                                                    |
| `settings`            | Part of `ReaderSettings`. With it your app owns the settings: they are not stored, and a changed value is applied while the book is open. Without it the browser remembers them.                                                                                                                                       |
| `onSettingsChange`    | All settings, after the reader changed one.                                                                                                                                                                                                                                                                            |
| `hide`                | Buttons to leave out: `toc`, `focus`, `fullscreen`, `view`, `export`, `fixText`, `settings`.                                                                                                                                                                                                                           |
| `onBack`              | Shows a back button.                                                                                                                                                                                                                                                                                                   |
| `onOpen`, `onError`   | `onOpen`: the book opened from `file` or `url`. `onError`: why it could not be opened (the reader shows that too), or why a PDF or DjVu page could not be drawn. A failed page is reported once per book, maybe before the reader reaches it, since nearby pages are drawn ahead; the rest of the book stays readable. |
| `shadow`              | `false` leaves out the shadow under the book and around the pages in scroll view, for a flat page. The default is `true`.                                                                                                                                                                                              |
| `className`, `style`  | For the outer element.                                                                                                                                                                                                                                                                                                 |

Text size and spacing in `settings` count only with `layout: "custom"`. A size of `"auto"` follows the reader's own size; `original` and `fit` bring their own
([reader.md](reader.md)).

`openBook(blob, name, askPassword?)` opens a book without the component (`askPassword(wrong)` returns a promise of the
password of a protected PDF; without it such a PDF is refused, and the component itself asks the reader) and `exportBook(book, format)` saves it as another format
(`txt`, `md`, `html`, `epub`, or `copy` to the clipboard). `pdf-print` prints every book except a PDF; a PDF has
`pdf-original`, which saves the file you pass as `originalFile`.

A `url` to a large PDF shows its first page before the whole file has arrived, when the server sends files in parts
([formats.md](formats.md), "PDF"). On another domain the server must also let the page read that it does:
`Access-Control-Expose-Headers: Accept-Ranges`. Otherwise the reader waits for the whole file. `onOpen` then gets the book
early: its `toc` is filled in when `book.complete` resolves.

## Assets

The PDF worker and the RAR decoder are separate files in `dist/assets`, found through `import.meta.url`. Vite's
dependency pre-bundling breaks that, so Vite apps set `optimizeDeps: { exclude: ["pageturn-reader"] }`. With a bundler
that does not copy such files, serve them yourself:

```ts
configureAssets({ pdfWorker: "/reader/pdf.worker.mjs", unrarWasm: "/reader/unrar.wasm" });
```

Some Chinese, Japanese and Korean PDFs need standard character maps, or their text is missing. The package has them in
`dist/cmaps`: serve that folder, with its `LICENSE`, and set `configureAssets({ pdfCharacterMaps: "/reader/cmaps/" })`.

DjVu needs a script the package does not contain, because DjVu.js is GPL-2.0+ and the package is MIT. Download it from
[DjVu.js](https://github.com/RussCoder/djvujs), serve it and set `configureAssets({ djvuScript: "/djvu.js" })`.

## In someone else's page

- `Reader` takes `contained`: it fills its parent instead of the window, goes fullscreen by itself, and hears keys only
  after a click or focus inside it (`keyScope.ts`), so the arrow keys keep scrolling the page around it.
- Sizes follow the reader, not the window: `.pt-reader` is the CSS container `pageturn`, so use `@container pageturn`
  and `cqw`/`cqh` in reader styles, never `@media (max-width)` and `vw`/`vh`. Touch sizes come from `--pt-tap`.
- `reader.css` holds everything the reader needs, with colours and resets under `.pageturn`. The app puts that class on
  `<html>`; the package on its own outer element. `styles.css` is for the app's other pages.
- With `contained` the reader and its loading screen use a `<div>` where the app has `<main>`, so your page keeps its only one.
- pdf.js adds a canvas to `<body>` to measure text. `textLayer.css` hides it, or it would make the page taller.
- The reader leaves `<html>` alone. The app sets its language and direction with `useDocumentLocale`.

## Limits

- Text sizes are in `rem`, so a page with a root font size other than 16 px scales the reader.
- One reader on a page works best. With two, the styles of one book also reach the other, and error texts and
  percentages follow the `locale` of the one drawn last.
- The fonts Literata, Inter and OpenDyslexic are not included. Load them in your page, or the reader uses system fonts.
- The browser's storage always keeps fix text rules, a book's encoding choice, print options, saved presets and the last settings tab;
  the settings and the language too when your app does not give them.
- On the server only the loading screen renders. Pass `locale` and `settings.theme` there, so server and browser draw
  the same.

## Release

`pnpm build:package`, then `npm pack` in `package/` and try the tarball in a copy of `examples/react`. Raise `version`
in `package/package.json`. Only the maintainer publishes, with `npm publish` in `package/`.
`scripts/third-party-notices.mjs` collects the licences of everything bundled into `dist/THIRD-PARTY-NOTICES.txt`.

Tests: `test/package.test.tsx`, `test/packageHost.test.tsx`; container sizes, keys and fullscreen need a browser.
