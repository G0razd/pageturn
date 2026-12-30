# Agent instructions

Pageturn is a static React 19 + Vite 6 + TypeScript PWA that reads e-books in the browser (pnpm through corepack,
deployed on Vercel). These rules apply to every AI coding agent; `CLAUDE.md` and `.github/copilot-instructions.md`
point here. Human contributors read [CONTRIBUTING.md](CONTRIBUTING.md), which has the same rules in more detail.

## Before you change anything

1. Read [docs/README.md](docs/README.md), then only the area doc it lists for the files you touch
   (`docs/formats.md`, `docs/reader.md`, `docs/plugins.md`, `docs/package.md`, `docs/app.md`,
   `docs/native-app.md`). Do not read every doc.
2. Find the existing helper, component or pattern and reuse it; do not build a parallel one.
3. Update that area doc in the same change when behaviour it describes changes.

## The gate

Run all five before you call work done; trust the exit code, not the printed summary.

```sh
corepack pnpm lint
./node_modules/.bin/prettier --check .
corepack pnpm knip
./node_modules/.bin/vitest run
corepack pnpm build
```

Use the local binaries or the package scripts, never `npx`. `corepack pnpm format` fixes formatting.

## Code rules

- No code comments. Names, small functions and tests carry the intent.
- Rules go in pure `.ts` functions with narrow inputs and a small test in `test/<area>.test.ts`; components only
  render. If a test has to render a whole page to reach a rule, move the rule.
- Mutation-check every new test: break the production line it covers and watch it fail. Assert literals, never a
  value derived from the code under test.
- No new dependencies unless the maintainer agreed to them.
- Imports carry the `.ts`/`.tsx` extension, except in `api/*.ts` (Vercel type-checks them; an extension fails the
  deploy).
- Privacy: book files are parsed in the browser and never uploaded.
- Never commit a copyrighted book, in fixtures or in the free books list. Test data is public domain or generated.
- Conventional commit subjects (`feat:`, `fix:`, `perf:`, `refactor:`, `docs:`, `test:`, `chore:`, `ci:`).

## Where things are

- Tests: `test/*.test.ts` (Vitest, jsdom where needed). `docs/README.md` maps each area to its tests.
- Reader features with their own button, panel, selection action or text marks are plugins (`src/plugins/`,
  [docs/plugins.md](docs/plugins.md)); do not wire them into `Reader.tsx`.
- The reader also ships as a React package (`src/package/`, [docs/package.md](docs/package.md)): reader styles go in
  `src/reader/reader.css` with `@container pageturn` and `cqw`/`cqh`, never viewport units or `window.inner*`.
- The Android and Windows app wraps the same reader (`src-tauri/`, `src/native/`, [docs/native-app.md](docs/native-app.md));
  shared code reaches it only through `src/shell.ts`.
- Free books: data in `src/catalog/books/<lang>.json`, schema `src/catalog/books/schema.json`, loaded by
  `src/catalog/freeBooks.ts`. Check new entries with `corepack pnpm check:free-books <lang>` (network) and
  `test/freeBooks.test.ts` (shape, no network).
- Generated pages, never hand-edited: guides (`corepack pnpm seo:guides`, content in `scripts/guides/<lang>/`),
  converter pages (`corepack pnpm seo:converter`, content in
  `scripts/converter-pages.json`) and the blog (`corepack pnpm seo:blog`, content in `scripts/blog-posts.json` and
  `scripts/blog/<lang>/`). Rerun the generator and its test instead.

## i18n

- `src/i18n/messages/en.ts` is the typed source of truth; every other `messages/<code>.ts` is typed `Messages`, so
  a missing key fails `tsc`.
- A new UI string is added to `en.ts` **and to every locale** in the same change; `test/i18n.test.ts` checks keys,
  placeholders (`{name}`) and plural forms. `corepack pnpm i18n:status [code]` lists keys missing or still English.
- Plurals are objects (`one`, `few`, `many`, `other`…) chosen by `Intl.PluralRules` from `count`. No HTML in
  messages: split rich text into key pairs. Translator notes: `src/i18n/messages/README.md`.
- Book content, product and format names are never translated; static pages in `public/` stay English.

## Gotchas

- **Escapes:** the agent tool layer decodes `\uXXXX` (and other backslash escapes) in heredocs and file writes into
  literal characters, which then fail eslint `no-irregular-whitespace` or silently change a regex. Write such escapes
  from a script that builds the backslash with `chr(92)` / `String.fromCharCode(92)`, then grep the file to confirm.
- Hash routing: in-book links must go through `reader/view.ts#internalLink` (`preventDefault`), or a book link
  replaces `#/read/<id>` and unmounts the reader.
- Set the route state in the same handler that opens a book (`App.tsx#openFile`).
- Never kill every `node.exe`; stop only a process you started (a dev server may belong to someone else).

## Verify UI

Start the dev server (`corepack pnpm dev`, http://localhost:5180) or the build (`corepack pnpm build` then
`corepack pnpm preview`, port 5181) and drive it with Playwright: open a book (the sample, a free book or a local
file), check desktop and a 390 px phone width, light and dark, and take screenshots into the git-ignored `.temp/`.
Headless browsers trip the slow-device check, so set `pageturn-settings` in `localStorage` (performance `smooth`,
pageTurn `flip`) before judging page-turn effects.
