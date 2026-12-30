# Contributing to Pageturn

Thanks for helping. Pageturn is a static React 19 + Vite PWA: every book is parsed in the browser, there is no
backend apart from one small fetch proxy (`api/fetch.ts`). Small, focused pull requests are the easiest to review.

## Set up

You need Node 24 or newer. pnpm comes through corepack, so nothing else is installed globally.

```sh
corepack enable
corepack pnpm install
corepack pnpm dev        # http://localhost:5180
```

`corepack pnpm preview` serves the production build on port 5181 (run `corepack pnpm build` first).

## Project layout

| Path                           | What lives there                                                                 |
| ------------------------------ | -------------------------------------------------------------------------------- |
| `src/book/`                    | Opening each format (sniffing, parsing, sanitising, table of contents)           |
| `src/reader/`                  | The book view, the scroll view, panels and settings                              |
| `src/plugins/`                 | The plugin API; search, Define/Explain and the text fix notice are plugins       |
| `src/package/`, `package/`     | The reader as a React package, with an app that uses it in `examples/react/`     |
| `src/export/`, `src/convert/`  | Copy, export and the converter screen                                            |
| `src/library/`, `src/catalog/` | The library, shelves and the free books shelf                                    |
| `src/i18n/`                    | UI languages; `messages/en.ts` is the source of every string                     |
| `src/remote/`, `api/`          | Opening a book from a link and the fetch proxy                                   |
| `public/`                      | Static SEO pages, icons, the sample book; some folders are generated (see below) |
| `scripts/`                     | Generators for static pages and the check scripts                                |
| `test/`                        | Vitest tests, one file per rule set                                              |
| `docs/`                        | How each area works; start at [docs/README.md](docs/README.md)                   |

Before you change an area, read [docs/README.md](docs/README.md) and the area doc it points to.

## The gate

Every pull request must pass all five, the same as CI (`.github/workflows/ci.yml`):

```sh
corepack pnpm lint
corepack pnpm format:check      # prettier --check .
corepack pnpm knip              # unused files, exports and dependencies
corepack pnpm test              # vitest run
corepack pnpm build             # tsc -b && vite build
```

`corepack pnpm format` fixes formatting. For a UI change, also open the app in a browser (desktop and a phone-sized
window, light and dark) and add a screenshot to the pull request.

## Code rules

- **No code comments.** Make the intent clear with names, small functions and tests.
- **Rules live in pure functions with a small test.** Keep logic (layout maths, sorting, parsing, fallbacks) in a
  plain `.ts` module with narrow inputs; components only render. See `src/library/shelf.ts` and `test/shelf.test.ts`.
- **Every new test must be able to fail.** Break the line it covers (invert a condition, return a wrong value) and
  watch the test go red before you commit it. Assert literal values, never a value computed by the code under test.
- **No new dependencies without discussion.** Open an issue first; the bundle is small on purpose and runs offline.
- **Privacy:** a book file is never uploaded. Everything is parsed in the browser. The only outgoing requests are a
  book link the reader opened (through the proxy when the host sends no CORS header) and Define/Explain lookups the
  reader asked for.
- **Match the code around you:** TypeScript strict, imports with the `.ts`/`.tsx` extension (but none in `api/*.ts`),
  prettier with a 110 column width.
- **Every UI string goes through `t()`** and exists in every language (see [Add a language](#add-a-language)).
- **No copyrighted books** in the repository, the tests or the free books list. Test fixtures are public domain or
  built in the test.
- Update the area doc in `docs/` in the same pull request when you change how something works.

## Commits and pull requests

Conventional commit subjects in the imperative: `feat: …`, `fix: …`, `perf: …`, `refactor: …`, `docs: …`,
`test: …`, `chore: …`, `ci: …`. One logical change per commit, about 50 characters in the subject; the body says why.

Fill in the pull request template: what and why, screenshots for UI, the gate, the i18n checklist and the docs you
updated. Issues: use the forms under **New issue** (bug, feature, new language, free book).

## Add a language

1. Add `{ code, name, dir }` to `LOCALES` in `src/i18n/locales.ts` (`name` in the language itself, `dir` is `rtl`
   for right-to-left scripts).
2. Copy `src/i18n/messages/en.ts` to `src/i18n/messages/<code>.ts`, change the export to
   `export const <code>: Messages = { … }` with `import type { Messages } from "./en.ts";`, and translate every value.
   Read [src/i18n/messages/README.md](src/i18n/messages/README.md) first (placeholders, plurals, tone).
3. Register it in `LOADERS` in `src/i18n/messages/index.ts` and in `src/i18n/messages/all.ts`.
4. Update the language count and list in `test/i18n.test.ts` and `docs/app.md` (Languages).
5. Run `corepack pnpm i18n:status <code>` to see keys that are missing or still in English, then
   `corepack pnpm test test/i18n.test.ts`.
6. Optional: a free books shelf for the language ([below](#add-a-free-book)) and blog translations
   (`scripts/blog/<code>/`, see `docs/app.md`, Blog).

To improve an existing translation, edit its `messages/<code>.ts` and run `corepack pnpm i18n:status <code>`.

## Add a reader plugin

A new reader feature with its own button, panel, selection action or text marks is a plugin, not more code in
`Reader.tsx`. Read [docs/plugins.md](docs/plugins.md), start from its example, put the plugin beside its feature
(`src/<feature>/plugin.tsx`) and add it to `BUILT_IN_PLUGINS` in `src/plugins/builtIn.ts`.

## Add a free book

The "Free books" shelf is data, not code: one JSON file per UI language in `src/catalog/books/<lang>.json`, checked
by `src/catalog/books/schema.json` (editors that read `$schema` validate it as you type).

```json
{
  "id": "gutenberg-1661",
  "source": "gutenberg",
  "title": "The Adventures of Sherlock Holmes",
  "author": "Arthur Conan Doyle",
  "language": "en",
  "url": "https://www.gutenberg.org/cache/epub/1661/pg1661-images-3.epub",
  "cover": "https://www.gutenberg.org/cache/epub/1661/pg1661.cover.medium.jpg",
  "year": 1892,
  "subjects": ["Detective and mystery stories"]
}
```

- `id` is `<source>-<the source's id>` and unique across all files; `language` matches the file name; `url` is a
  direct `https` link to an EPUB, `cover` to a JPEG or PNG. `year` and `subjects` are optional.
- For Project Gutenberg book number `N`: `url` is `https://www.gutenberg.org/cache/epub/N/pgN-images-3.epub`, `cover`
  is `https://www.gutenberg.org/cache/epub/N/pgN.cover.medium.jpg`.
- Only public-domain or openly licensed books, where everyone the Gutenberg record names (author, translator,
  illustrator) died more than 70 full years ago. When the record has no death year, look it up and add `diedBy` and a
  `reason` with the source to `scripts/free-book-exceptions.json`; a year nobody can find keeps the book off. A shelf shows 4 to 8 books in file order; a language with fewer than 4
  shows the English shelf.
- A new language file is picked up by itself; its name must be a code from `LOCALES`.

Check the links, then run the tests:

```sh
corepack pnpm check:free-books cs          # one language; no argument checks every file
corepack pnpm test test/freeBooks.test.ts
```

`check:free-books` downloads the first bytes of every EPUB and cover and opens each EPUB through the live proxy
(`https://pageturn-ebook-reader.vercel.app/api/fetch?url=`), as the app does; it also reads the
death years from each Gutenberg record. It prints `FAIL` with the reason and exits 1 when anything fails. `--no-proxy` skips the proxy.

## Turn a submitted text fix into a built-in

Readers send rule sets from the reader's Fix text panel as issues labelled `text-fix` (form
`.github/ISSUE_TEMPLATE/text-fix-rule.yml`). To ship one:

1. Check the rules against the snippet or a public-domain book with the same problem; drop rules that would also
   change correct text in other books (a built-in is offered for every book of its language).
2. Add the rule set to `src/book/fixes/<lang>.json` (`all.json` when it fits every language). The file is the
   exported JSON: `{ "format": "pageturn-text-rules", "version": 1, "name", "language", "rules": [...] }`; give it a
   clear English `name`, it is shown as is. One file holds one set.
3. Add a case to `test/textRules.test.ts` (`built-in fixes`) with a short generated sample it must fix, then run the
   gate. If the problem is a whole wrong encoding, prefer a detector in `src/book/encodingRepair.ts` instead.

Built-ins are never applied by themselves: the panel lists those that match the open book under "Suggested fixes".

## Add a file format

1. Teach `detectFormat` in `src/book/open.ts` to recognise it (bytes first, the extension second) and add its
   extensions to `ACCEPTED_EXTENSIONS`.
2. Write the opener as its own lazily imported module, `src/book/<format>.ts`, returning a `ReflowBook` (text) or a
   `PagedBook` (page images) from `src/book/types.ts`, and dispatch to it in `openBook`.
3. Add the type to `FILE_TYPES` in `src/fileTypes.ts` with its icons `public/file-icons/<id>.{svg,png,ico}` and its
   row in `public/windows/pageturn-file-icons.ps1`; `test/fileTypes.test.ts` keeps them in step.
4. Add a test with a small public-domain or generated sample, and a section in `docs/formats.md`.

## Add a static page

- **Converter pages** (`public/convert/`, `public/<from>-to-<to>/`) are generated: edit `scripts/converter-pages.json`
  and run `corepack pnpm seo:converter` ([scripts/converter-pages.mjs](scripts/converter-pages.mjs)).
- **Blog posts** (`public/**/blog/`) are generated: add the post to `scripts/blog-posts.json` and its texts to
  `scripts/blog/<lang>/`, then run `corepack pnpm seo:blog` ([scripts/blog-pages.mjs](scripts/blog-pages.mjs)).
- **Guide pages** (`public/<slug>/`, `public/cs/<slug>/`) are generated: edit `scripts/guides/<lang>/` and run
  `corepack pnpm seo:guides` ([scripts/guide-pages.mjs](scripts/guide-pages.mjs)). A new English slug also goes in
  `SEO_PAGE_PATH` in `vite.config.ts`.

Never hand-edit generated pages; a rerun overwrites them. `docs/app.md` (SEO pages) has the details.

## Licence

By contributing you agree that your contribution is released under the [MIT licence](LICENSE).
