# Docs map

Read this first, then only the area doc for the code you touch.

| Area                                     | Doc                      | Entry files                                                                  | Tests                                                             |
| ---------------------------------------- | ------------------------ | ---------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Opening books (formats, sanitising, TOC) | [formats.md](formats.md) | `src/book/{open,mobi,pdf,sanitize,headings,runningHeads,types}.ts`           | `test/{open,sanitize,runningHeads}.test.ts`                       |
| Reader (book view, scroll view, panels)  | [reader.md](reader.md)   | `src/reader/*`                                                               | `test/{layout,settings,settingsImmersive,perf,textRange}.test.ts` |
| Search                                   | [reader.md](reader.md)   | `src/search/search.ts`, `src/reader/SearchPanel.tsx`                         | `test/search.test.ts`                                             |
| Library, PWA, SEO                        | [app.md](app.md)         | `src/App.tsx`, `src/library/*`, `src/pwa.ts`, `vite.config.ts`, `index.html` | none (verify in a browser)                                        |
| Links, proxy, share, embed               | [app.md](app.md)         | `src/remote/*`, `src/share/*`, `api/fetch.ts`                                | `test/{remote,share}.test.ts`                                     |

Stack: React 19, Vite 6, TypeScript, pnpm. Static site, no backend; deployed on Vercel (`vercel.json`).
