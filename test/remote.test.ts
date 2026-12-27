import { describe, expect, it } from "vitest";
import { allowedUrl } from "../src/remote/allowedUrl.ts";
import { deriveFileName } from "../src/remote/fileName.ts";
import { describeProgress } from "../src/remote/progress.ts";

describe("allowedUrl", () => {
  it("accepts public http and https links", () => {
    expect(allowedUrl("https://example.com/book.epub")?.href).toBe("https://example.com/book.epub");
    expect(allowedUrl("http://93.184.216.34/a.pdf")?.hostname).toBe("93.184.216.34");
    expect(allowedUrl("https://[2606:4700::1111]/a.pdf")).not.toBeNull();
  });

  it("refuses other schemes and malformed input", () => {
    expect(allowedUrl("ftp://example.com/a.epub")).toBeNull();
    expect(allowedUrl("file:///etc/passwd")).toBeNull();
    expect(allowedUrl("javascript:alert(1)")).toBeNull();
    expect(allowedUrl("not a url")).toBeNull();
    expect(allowedUrl("")).toBeNull();
  });

  it("refuses credentials in the link", () => {
    expect(allowedUrl("https://user:pass@example.com/a.epub")).toBeNull();
  });

  it("refuses known pirate-library hosts on any domain ending", () => {
    for (const host of [
      "annas-archive.org",
      "www.annas-archive.se",
      "libgen.is",
      "download.libgen.li",
      "z-lib.io",
      "sci-hub.se",
      "library.lol",
      "cdn.library.lol",
      "zlibrary-global.se",
      "libgen-mirror.xyz",
      "oceanofpdf.com",
    ])
      expect(allowedUrl(`https://${host}/book.epub`), host).toBeNull();
  });

  it("refuses a pirate-library host written in capitals, with a port or a trailing dot", () => {
    expect(allowedUrl("https://LIBGEN.IS.:443/book.epub")).toBeNull();
  });

  it("does not refuse hosts that only look like a pirate library", () => {
    for (const host of [
      "mylibgen.example.com",
      "library.com",
      "lol.example.com",
      "mylibrary.lol",
      "libgenx.example.com",
      "anna.example.org",
      "openlibrary.org",
    ])
      expect(allowedUrl(`https://${host}/book.epub`)?.hostname, host).toBe(host);
  });

  it("refuses local and internal host names", () => {
    for (const host of [
      "localhost",
      "localhost.",
      "app.localhost",
      "printer.local",
      "db.internal",
      "intranet",
    ])
      expect(allowedUrl(`http://${host}/a.epub`), host).toBeNull();
  });

  it("refuses private, loopback and link-local IPv4", () => {
    for (const host of [
      "127.0.0.1",
      "0.0.0.0",
      "10.1.2.3",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.1",
      "169.254.169.254",
      "100.64.0.1",
      "224.0.0.1",
      "2130706433",
      "0x7f.1",
    ])
      expect(allowedUrl(`http://${host}/`), host).toBeNull();
  });

  it("allows public IPv4 next to the private ranges", () => {
    for (const host of ["172.15.0.1", "172.32.0.1", "192.169.0.1", "100.63.0.1", "11.0.0.1"])
      expect(allowedUrl(`http://${host}/`), host).not.toBeNull();
  });

  it("refuses loopback, unique-local, link-local and mapped IPv6", () => {
    for (const host of [
      "::1",
      "::",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "::ffff:a00:1",
    ])
      expect(allowedUrl(`http://[${host}]/`), host).toBeNull();
  });
});

describe("deriveFileName", () => {
  it("prefers the Content-Disposition file name", () => {
    expect(deriveFileName("https://x.org/dl?id=3", 'attachment; filename="War and Peace.epub"', null)).toBe(
      "War and Peace.epub",
    );
    expect(deriveFileName("https://x.org/dl", "attachment; filename*=UTF-8''Na%C3%AFve.mobi", null)).toBe(
      "Naïve.mobi",
    );
    expect(deriveFileName("https://x.org/dl", "attachment; filename=plain.pdf; size=3", null)).toBe(
      "plain.pdf",
    );
  });

  it("falls back to the last path segment", () => {
    expect(deriveFileName("https://x.org/books/My%20Book.azw3?x=1", null, null)).toBe("My Book.azw3");
  });

  it("adds an extension from the content type when the name has none", () => {
    expect(deriveFileName("https://x.org/download/42", null, "application/pdf; charset=binary")).toBe(
      "42.pdf",
    );
    expect(deriveFileName("https://x.org/", null, "application/epub+zip")).toBe("book.epub");
    expect(deriveFileName("https://x.org/", null, null)).toBe("book");
  });

  it("keeps a name that already has an extension", () => {
    expect(deriveFileName("https://x.org/a.epub", null, "application/pdf")).toBe("a.epub");
  });

  it("names a text link without a known ending as a text file", () => {
    const name = (url: string) => deriveFileName(url, null, "text/plain; charset=UTF-8");
    expect(name("https://www.gutenberg.org/ebooks/1342.txt.utf-8")).toBe("1342.txt");
    expect(name("https://x.org/cache/pg1342.txt.utf8")).toBe("pg1342.txt");
    expect(name("https://x.org/read/1342")).toBe("1342.txt");
    expect(name("https://x.org/download.php?id=3")).toBe("download.php.txt");
  });

  it("keeps the ending of a book that is served as text", () => {
    expect(deriveFileName("https://x.org/Alice.EPUB", null, "text/plain")).toBe("Alice.EPUB");
    expect(deriveFileName("https://x.org/alice.fb2", null, "text/plain")).toBe("alice.fb2");
  });

  it("strips path separators from the name", () => {
    expect(deriveFileName("https://x.org/dl", 'attachment; filename="../a/b.epub"', null)).toBe(
      "..-a-b.epub",
    );
  });
});

describe("describeProgress", () => {
  it("shows the percentage when the total is known", () => {
    expect(describeProgress(5 * 1024 * 1024, 10 * 1024 * 1024)).toBe("Downloading… 5.0 MB of 10.0 MB (50%)");
  });

  it("caps the percentage at 100", () => {
    expect(describeProgress(3000, 2000)).toBe("Downloading… 3 kB of 2 kB (100%)");
  });

  it("shows only the loaded size when the total is unknown", () => {
    expect(describeProgress(2048, null)).toBe("Downloading… 2 kB");
  });
});
