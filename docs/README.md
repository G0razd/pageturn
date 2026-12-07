# Docs map

Read this first, then only the area doc for the code you touch.

| Area                                     | Doc                      | Entry files                                                                                                          | Tests                                                                     |
| ---------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Opening books (formats, sanitising, TOC) | [formats.md](formats.md) | `src/book/{open,c1Repair,splitChapters,mobi,pdf,djvu,sanitize,headings,runningHeads,types}.ts`                       | `test/{open,sanitize,runningHeads,splitChapters,c1Repair}.test.ts`        |
| Reader (book view, scroll view, panels)  | [reader.md](reader.md)   | `src/reader/*`                                                                                                       | `test/{layout,settings,settingsImmersive,perf,textRange,spreads}.test.ts` |
| Define and explain (selection bar)       | [reader.md](reader.md)   | `src/lookup/*`                                                                                                       | `test/lookup{Language,Text,Parsers}.test.ts`                              |
| Search                                   | [reader.md](reader.md)   | `src/search/search.ts`, `src/reader/SearchPanel.tsx`                                                                 | `test/search.test.ts`                                                     |
| Library, PWA, SEO                        | [app.md](app.md)         | `src/App.tsx`, `src/library/*`, `src/pwa.ts`, `src/fileTypes.ts`, `vite.config.ts`, `index.html`, `public/windows/*` | `test/fileTypes.test.ts`, verify in a browser                             |
| Links, proxy, share, embed               | [app.md](app.md)         | `src/remote/*`, `src/share/*`, `api/fetch.ts`                                                                        | `test/{remote,share}.test.ts`                                             |
| Languages (UI i18n)                      | [app.md](app.md)         | `src/i18n/*`                                                                                                         | `test/i18n.test.ts`                                                       |

Stack: React 19, Vite 6, TypeScript, pnpm. Static site, no backend; deployed on Vercel (`vercel.json`).
