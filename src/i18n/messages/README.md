# Notes for translators

Each language is one file here, `<code>.ts`, holding every key of `en.ts` (the source of truth). Adding a new
language is described in [CONTRIBUTING.md](../../../CONTRIBUTING.md#add-a-language).

```sh
corepack pnpm i18n:status          # per language: keys missing, keys still identical to English
corepack pnpm i18n:status cs       # the same for one language, with the key names
corepack pnpm test test/i18n.test.ts
```

A key that is identical to English is not always wrong (`PDF`, `A4`, `Auto` in some languages); the list only shows
where to look.

## Tone

- Short, plain and friendly, the way a good reading app talks. Keep the form of address the file already uses
  (Czech uses the polite form, German the informal `du`) and stay consistent within the language.
- Buttons are verbs or short nouns ("Open", "Export"); keep them short, they sit in narrow toolbars on phones.
- Use your language's own quotation marks, ellipsis and number style (`„…“`, `«…»`, `…`).

## Placeholders

`{name}`, `{count}`, `{title}` and friends are filled in by the app. Keep them exactly as written (do not translate
the word inside the braces) and use only the placeholders the English text has. Move them wherever your grammar
needs. Numbers are formatted for your language by the app.

## Plurals

An entry with an object is a plural:

```ts
"shelf.bookCount": { one: "{count} book", other: "{count} books" },
```

Use the plural categories your language needs (`zero`, `one`, `two`, `few`, `many`, `other`), as defined by
[CLDR](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html). Czech uses `one`, `few`
and `other` for whole numbers; Japanese only `other`. The test fails when a category your language uses for whole
numbers is missing.

## Rich text

There is no HTML inside a message. Text around a link or emphasis is split into key pairs (`home.titleStart` /
`home.titleEnd`, `footer.madeWithStart` / `footer.madeWithEnd`); translate each part so they read naturally joined
around the highlighted word. Every part must contain some text.

## Right to left

Set `dir: "rtl"` for the language in `src/i18n/locales.ts`. The app mirrors the interface but keeps the book pages,
the pager and the hero art left to right. Write the text in its natural order; do not add direction marks unless a
mixed Latin and RTL string renders wrongly.

## Do not translate

- Product and format names: Pageturn, MOBI, EPUB, AZW3, PDF, DjVu, FB2, CBZ, Kindle, Project Gutenberg.
- Units and paper sizes: kB, MB, px, A4, A5, Letter.
- Book content; the app never translates the book itself.

## Writing special characters

Type characters directly in UTF-8. If you need an invisible character such as a non-breaking space, write it as a
`\u00a0` escape from a script, not by hand in a tool that may turn it into a literal invisible character
(see [AGENTS.md](../../../AGENTS.md), Gotchas).
