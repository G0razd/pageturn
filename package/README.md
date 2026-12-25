# pageturn-reader

The reader of [Pageturn](https://pageturn-ebook-reader.vercel.app) as a React component. It opens EPUB, MOBI, AZW3,
PDF, FB2, CBZ, CBR, TXT, HTML, DOCX, ODT, RTF and DOC files in the browser, as a book with turning pages or as one
scrolling column, with search, contents, reading settings, export and plugins. Files are parsed in the browser and
never uploaded.

```sh
npm install pageturn-reader
```

```tsx
import { PageturnReader } from "pageturn-reader";
import "pageturn-reader/style.css";

export const Book = () => (
  <div style={{ height: 640 }}>
    <PageturnReader url="/books/alice.epub" onProgress={(location, fraction) => save(location, fraction)} />
  </div>
);
```

The reader fills its parent, so give the parent a height. React 19 is required.

## Vite

Exclude the package from dependency pre-bundling, or the PDF worker is not found on the dev server:

```js
export default defineConfig({ optimizeDeps: { exclude: ["pageturn-reader"] } });
```

## Documentation

[All props, plugins, assets and limits](https://github.com/G0razd/pageturn/blob/main/docs/package.md), and an
[example app](https://github.com/G0razd/pageturn/tree/main/examples/react).

## License

MIT. The bundled libraries and their licences are listed in `dist/THIRD-PARTY-NOTICES.txt`.
