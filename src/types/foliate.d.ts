declare module "foliate-js/mobi.js" {
  export type FoliateText = string | Record<string, string>;

  export type FoliateContributor = string | { name?: FoliateText };

  export interface FoliateTocItem {
    label?: string | null;
    href?: string;
    subitems?: FoliateTocItem[];
  }

  export interface FoliateSection {
    id?: number | string;
    linear?: string;
    load?: () => Promise<string | null>;
    resolveHref?: (href: string) => string;
  }

  export interface FoliateResolved {
    index: number;
    anchor: (doc: Document) => Element | number | null;
  }

  export interface FoliateMetadata {
    title?: FoliateText;
    author?: FoliateContributor | FoliateContributor[];
    language?: string | string[];
    publisher?: unknown;
    description?: string;
  }

  export interface FoliateBook {
    sections: FoliateSection[];
    toc?: FoliateTocItem[];
    metadata: FoliateMetadata;
    getCover(): Promise<Blob | null | undefined>;
    resolveHref(
      href: string,
    ): FoliateResolved | null | undefined | Promise<FoliateResolved | null | undefined>;
    isExternal(uri: string): boolean;
    destroy(): void;
  }

  export class MOBI {
    constructor(options: { unzlib: (data: Uint8Array) => Uint8Array });
    headers: { mobi: { version: number } };
    decode(bytes: AllowSharedBufferSource): string;
    open(file: Blob): Promise<FoliateBook>;
  }
}

declare module "foliate-js/epub.js" {
  import type { FoliateBook } from "foliate-js/mobi.js";

  export interface EpubBook extends FoliateBook {
    resources: {
      spine: { idref: string | null }[];
      getItemByID(id: string | null): object | undefined;
    };
  }

  export class EPUB {
    constructor(loader: {
      loadText(name: string): string | null | Promise<string | null>;
      loadBlob(name: string): Blob | null | Promise<Blob | null>;
      getSize(name: string): number;
    });
    init(): Promise<EpubBook>;
  }
}

declare module "foliate-js/fb2.js" {
  import type { FoliateBook } from "foliate-js/mobi.js";

  export function makeFB2(file: Blob): Promise<FoliateBook>;
}
