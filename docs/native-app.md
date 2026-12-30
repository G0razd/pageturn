# Android and Windows app

One [Tauri 2](https://v2.tauri.app/) app around the same reader and library as the web app. The web app stays complete;
nothing here changes its pages except the unlinked route `#/send`.

## What is packed

`vite.app.config.mjs` builds `app/index.html` with `src/native/main.tsx` into `dist-app/`. `import.meta.env.APP_ONLY` is
true there, so the landing page, converter and `#/send` are dropped at build time; the blog and static pages in
`public/` are never copied. `scripts/packed-files.mjs` copies the only two things the app needs from `public/`
(the icon and the DjVu decoder), and fonts come from `app/fonts/`, so the app starts and reads offline.

`src/shell.ts` is the one seam: `configureShell` is called only by `src/native/main.tsx`, and shared code asks
`appShell()` (null on the web) for what the app does its own way: bringing books, opened files, saving, printing,
downloads by link, the privacy link.

The script also packs `licences/` (Pageturn, fonts, npm packages; the DjVu decoder carries its own). Google Play texts, pictures and
the checklist are in [store/](../store/README.md).

## Bringing books from the web app

A Tauri web view has its own storage, so the app cannot see the books of an installed web app. Two ways carry them:

1. **One press.** The app opens a port on `127.0.0.1` with a random key (`src-tauri/src/receiver.rs`, 15 minutes, one
   library) and opens `<web app>/#/send?port=…&key=…` in the browser. `SendBooks` posts the library there. Only the
   origin in `publisher.json` with the right key is accepted; a debug build also takes `http://localhost:5181`.
   Chrome asks the reader to allow a connection to apps on this device.
2. **A file.** The same page saves `pageturn-books.pageturn`, which the app opens like a book. It works when the
   browser refuses the port, and it is also a backup.

The pack (`src/handover/pack.ts`) is a magic line, the length and JSON of a manifest, then the book files one after
another. `bringBooks` adds books one at a time through `store.ts#bringBook`: file first, checked, then the shelf entry. It
never replaces a different file with the same id, keeps the place that was reached last (`placedAt`, which opening a
book does not change), and names every book that stayed behind. The web
app only reads, so a break at any moment leaves its copy whole. Settings are taken only into an empty app.

## Files from other apps

- **Android**: the intent filters in `src-tauri/gen/android/app/src/main/AndroidManifest.xml` (open and share). The shared
  file is copied into the cache before it is read.
- **Windows**: `src-tauri/windows/open-with.nsh` adds Pageturn to "Open with" without taking over any default; only
  `.pageturn` belongs to it.

`src-tauri/src/inbox.rs` holds the files until the page asks for them. A new type in `src/fileTypes.ts` must be added to
both lists; `test/appPackage.test.ts` fails otherwise.

## Build

Needs Rust, and for Android a JDK 21, the Android SDK (platform 36, build tools 36, NDK 28) with `JAVA_HOME`,
`ANDROID_HOME` and `NDK_HOME` set, and `rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android`.

```sh
corepack pnpm dev:app                                          # the app's pages in a browser, port 5190
corepack pnpm tauri build                                      # Windows installer
corepack pnpm tauri android build --debug --apk --target x86_64  # emulator
corepack pnpm tauri android build --aab                        # Google Play bundle
```

To try the hand-over without the live site, set `VITE_WEB_APP=http://localhost:5181` for a debug build and run
`corepack pnpm preview`.

`publisher.json` is the only place for the publisher, contact, privacy page, web app address and package name. The package
name cannot change after the first upload to Google Play. The privacy link shows only once `privacyPage` is filled in.
`useHttpsScheme` must never change after release: it is part of the origin the books are stored under.
