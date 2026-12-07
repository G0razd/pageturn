const TYPE_EXTENSIONS: Record<string, string> = {
  "application/pdf": ".pdf",
  "application/epub+zip": ".epub",
  "application/x-mobipocket-ebook": ".mobi",
  "application/vnd.amazon.ebook": ".azw3",
};

const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const fromDisposition = (disposition: string | null) => {
  if (!disposition) return null;
  const extended = /filename\*\s*=\s*[^']*'[^']*'([^;]+)/i.exec(disposition)?.[1];
  if (extended) return decode(extended.trim());
  const quoted = /filename\s*=\s*"([^"]+)"/i.exec(disposition)?.[1];
  if (quoted) return quoted;
  return /filename\s*=\s*([^;]+)/i.exec(disposition)?.[1]?.trim() ?? null;
};

const fromPath = (url: URL) => {
  const last = url.pathname.split("/").filter(Boolean).pop();
  return last ? decode(last) : null;
};

export function deriveFileName(url: string, disposition: string | null, contentType: string | null) {
  const base = (fromDisposition(disposition) ?? fromPath(new URL(url)) ?? "book")
    .replace(/[^\p{L}\p{N} ._()-]+/gu, "-")
    .trim();
  if (/\.[a-z0-9]{2,5}$/i.test(base)) return base;
  const extension = TYPE_EXTENSIONS[(contentType ?? "").split(";")[0]!.trim().toLowerCase()];
  return extension ? `${base}${extension}` : base;
}
