## What and why

<!-- What changes for the reader, and why. Link the issue: Closes #123 -->

## Screenshots

<!-- For UI changes: before and after, desktop and phone width, light and dark. Delete for non-UI changes. -->

## Gate

- [ ] `corepack pnpm lint`
- [ ] `corepack pnpm format:check`
- [ ] `corepack pnpm knip`
- [ ] `corepack pnpm test`
- [ ] `corepack pnpm build`
- [ ] New tests fail when the line they cover is broken (mutation-checked)
- [ ] No new dependency, or it was agreed in an issue first
- [ ] No copyrighted book or file added

## i18n

- [ ] No new UI strings, or
- [ ] every new string is in `src/i18n/messages/en.ts` and in every locale (`corepack pnpm i18n:status` shows nothing missing)
- [ ] No HTML inside messages; placeholders and plural forms match English

## Docs

- [ ] The area doc in `docs/` (and `docs/README.md` for new files or tests) describes the change, or nothing it describes changed
