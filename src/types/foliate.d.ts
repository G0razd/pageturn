declare module "foliate-js/mobi.js" {
  export interface FoliateTocItem {
    label: string;
    href?: string;
    subitems?: FoliateTocItem[];
  }

  export interface FoliateSection {
    id?: number;
    linear?: string;
    load?: () => Promise<string>;
  }

  export interface FoliateResolved {
    index: number;
    anchor: (doc: Document) => Element | null;
  }

  export interface FoliateMetadata {
    title?: string;
    author?: string[];
    language?: string;
    publisher?: string;
    description?: string;
  }

  export interface FoliateBook {
    sections: FoliateSection[];
    toc?: FoliateTocItem[];
    metadata: FoliateMetadata;
    getCover(): Promise<Blob | undefined>;
    resolveHref(href: string): FoliateResolved | undefined | Promise<FoliateResolved | undefined>;
    isExternal(uri: string): boolean;
    destroy(): void;
  }

  export function isMOBI(file: Blob): Promise<boolean>;

  export class MOBI {
    constructor(options: { unzlib: (data: Uint8Array) => Uint8Array });
    open(file: Blob): Promise<FoliateBook>;
  }
}
