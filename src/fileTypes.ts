export interface FileType {
  id: string;
  accept: Record<string, string[]>;
}

export const FILE_TYPES: FileType[] = [
  { id: "mobi", accept: { "application/x-mobipocket-ebook": [".mobi", ".azw", ".prc"] } },
  { id: "azw3", accept: { "application/vnd.amazon.ebook": [".azw3"] } },
  { id: "epub", accept: { "application/epub+zip": [".epub"] } },
  {
    id: "fb2",
    accept: { "application/x-fictionbook+xml": [".fb2"], "application/x-zip-compressed-fb2": [".fbz"] },
  },
  { id: "pdf", accept: { "application/pdf": [".pdf"] } },
  { id: "djvu", accept: { "image/vnd.djvu": [".djvu", ".djv"] } },
  { id: "cbz", accept: { "application/vnd.comicbook+zip": [".cbz"] } },
  { id: "cbr", accept: { "application/vnd.comicbook-rar": [".cbr"] } },
  { id: "zip", accept: { "application/zip": [".zip"] } },
  {
    id: "rar",
    accept: { "application/vnd.rar": [".rar"], "application/x-rar-compressed": [".rar"] },
  },
  { id: "txt", accept: { "text/plain": [".txt", ".text"] } },
  {
    id: "html",
    accept: { "text/html": [".html", ".htm"], "application/xhtml+xml": [".xhtml"] },
  },
  {
    id: "docx",
    accept: {
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
      "application/vnd.ms-word.document.macroEnabled.12": [".docm"],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.template": [".dotx"],
      "application/vnd.ms-word.template.macroEnabled.12": [".dotm"],
    },
  },
  { id: "odt", accept: { "application/vnd.oasis.opendocument.text": [".odt"] } },
  { id: "rtf", accept: { "application/rtf": [".rtf"], "text/rtf": [".rtf"] } },
  { id: "doc", accept: { "application/msword": [".doc"] } },
];

export function extensionsOf(type: FileType): string[] {
  return [...new Set(Object.values(type.accept).flat())];
}

export function fileHandlers(types: FileType[]) {
  return types.map((type) => ({
    action: "/",
    accept: type.accept,
    icons: [
      { src: `/file-icons/${type.id}.png`, sizes: "256x256", type: "image/png" },
      { src: `/file-icons/${type.id}.svg`, sizes: "any", type: "image/svg+xml" },
    ],
    launch_type: "single-client",
  }));
}
