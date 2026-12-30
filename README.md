# Pageturn — free online MOBI, EPUB, AZW3, PDF & DjVu e-book reader

**[pageturn-ebook-reader.vercel.app](https://pageturn-ebook-reader.vercel.app/)**

Open a Kindle (`.mobi`, `.azw3`, `.azw`, `.prc`), EPUB, PDF or DjVu (`.djvu`, `.djv`) file in your browser and read it like a real book:

- **Animated page-flip book**: two-page spreads on wide screens, one page with swipe turns on phones.
- **Website-like view**: one continuous, uninterrupted column you just scroll.
- **Images**: covers, illustrations and inline figures from MOBI/KF8 and EPUB files are shown where they belong.
- **Full-text search**: case- and accent-insensitive, with the match highlighted on the page.
- **Chapters and links**: table of contents, footnotes and cross-references work in both views.
- **Private and offline**: your books are not uploaded. It's an installable PWA, keeps your books in the browser, and
  remembers where you stopped. Installed on desktop Chrome/Edge, it opens `.mobi`/`.azw3`/`.epub`/`.pdf`/`.djvu` files from the OS.

FB2 is next.

## Develop

```sh
pnpm install
pnpm dev          # http://localhost:5180
```

Gates (CI runs the same): `pnpm lint`, `pnpm format:check`, `pnpm build`, `pnpm test`, `pnpm knip`.

How the code fits together: [docs/README.md](docs/README.md).

## Use the reader in your own app

The reader is also a React component, `pageturn-reader`: [docs/package.md](docs/package.md) has its props, and
[examples/react](examples/react) a page that uses it.

## Contributing

Contributions are welcome: code, translations and free books.

- [CONTRIBUTING.md](CONTRIBUTING.md): setup, the gate every pull request passes, code rules, and how to add a
  language, a free book, a file format or a static page.
- [AGENTS.md](AGENTS.md): instructions for AI coding agents (`CLAUDE.md` and `.github/copilot-instructions.md` point
  to it).
- Translators: [src/i18n/messages/README.md](src/i18n/messages/README.md) and `pnpm i18n:status`.
- Free books: one JSON file per language in [src/catalog/books/](src/catalog/books/), checked with
  `pnpm check:free-books`.
- Issues and pull requests use the templates in [.github/](.github/).

## Credits

MOBI/KF8 and EPUB parsing: [foliate-js](https://github.com/johnfactotum/foliate-js) (MIT). PDF rendering:
[pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0). DjVu decoding:
[DjVu.js](https://github.com/RussCoder/djvujs) by RussCoder (GPL-2.0+), shipped unmodified as a separate file in `public/vendor/djvu`. Page turns: [StPageFlip](https://github.com/Nodlik/StPageFlip)
(MIT). Sample book: _Alice's Adventures in Wonderland_, illustrated by Arthur Rackham, from
[Project Gutenberg](https://www.gutenberg.org/ebooks/28885) (public domain in the USA).

## License

MIT
