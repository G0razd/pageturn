export interface SiteLink {
  label: string;
  href: string;
}

const READERS: { label: string; en: string; cs: string }[] = [
  { label: "MOBI", en: "mobi-reader", cs: "ctecka-mobi" },
  { label: "EPUB", en: "epub-reader", cs: "ctecka-epub" },
  { label: "AZW3", en: "azw3-reader", cs: "ctecka-azw3" },
  { label: "PDF", en: "pdf-reader", cs: "ctecka-pdf" },
  { label: "DjVu", en: "djvu-reader", cs: "ctecka-djvu" },
  { label: "FB2", en: "fb2-reader", cs: "ctecka-fb2" },
  { label: "CBZ/CBR", en: "cbz-cbr-comic-reader", cs: "ctecka-komiksu-cbz-cbr" },
];

export const readerLinks = (locale: string): SiteLink[] =>
  READERS.map(({ label, en, cs }) => ({ label, href: locale === "cs" ? `/cs/${cs}/` : `/${en}/` }));

export const convertHref = (locale: string) => (locale === "cs" ? "/cs/prevodnik-e-knih/" : "/convert/");
const CZECH_READERS = new Set(["cs", "sk"]);
export const privacyHref = (locale: string) =>
  CZECH_READERS.has(locale) ? "/cs/ochrana-soukromi/" : "/privacy/";
export const termsHref = (locale: string) => (CZECH_READERS.has(locale) ? "/cs/podminky/" : "/terms/");
export const aboutHref = (locale: string) => (locale === "cs" ? "/cs/o-pageturnu/" : "/about/");
