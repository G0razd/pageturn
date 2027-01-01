// @vitest-environment jsdom
import { strToU8, zipSync } from "fflate";
import { createExtractorFromData, UnrarError } from "node-unrar-js";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { configureAssets } from "../src/book/assets.ts";
import { openBook } from "../src/book/open.ts";
import { setActiveLocale } from "../src/i18n/translate.ts";
import { pdfFile, prepareNodePdf } from "./pdfFile.ts";
import { MESSAGES } from "../src/i18n/messages/all.ts";
import { registerMessages } from "../src/i18n/messages/index.ts";

registerMessages(MESSAGES);

vi.mock("node-unrar-js", async (original) => ({
  ...(await original<typeof import("node-unrar-js")>()),
  createExtractorFromData: vi.fn(),
}));

const DAMAGED =
  "This file is damaged or incomplete, so Pageturn cannot open it. Download or copy it again, then open the new file.";
const LOCKED = "This archive is password protected. Unpack it with the password, then open the book inside.";
const RAR = strToU8("Rar!\x1a\x07\x00 rest", true);
const STORY = strToU8("The lantern burned all night. ".repeat(200));

const file = (bytes: Uint8Array) => new Blob([bytes.slice().buffer]);
const half = (bytes: Uint8Array) => bytes.slice(0, bytes.length / 2);
const zip = (files: Record<string, Uint8Array>) => zipSync(files, { level: 0 });
const pdfBytes = async (keep: number) =>
  new Uint8Array(await pdfFile([["The lantern burned."]]).arrayBuffer()).slice(0, keep);

function lockedZip(files: Record<string, Uint8Array>): Uint8Array {
  const bytes = zipSync(files);
  bytes[6]! |= 1;
  bytes.fill(0xff, 40, 60);
  return bytes;
}

const failureOf = (bytes: Uint8Array, name: string) =>
  openBook(file(bytes), name).then(
    () => {
      throw new Error("The file opened");
    },
    (failure: Error) => failure,
  );

let logged: ReturnType<typeof vi.spyOn>;

beforeAll(prepareNodePdf);

beforeEach(() => {
  setActiveLocale("en");
  logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  logged.mockRestore();
  vi.unstubAllGlobals();
});

describe("a damaged file", () => {
  it.each([
    ["EPUB", "tales.epub", () => half(zip({ mimetype: strToU8("application/epub+zip"), story: STORY }))],
    ["EPUB without its container", "tales.epub", () => zip({ story: STORY })],
    ["ZIP", "tales.zip", () => half(zip({ "tales.txt": STORY }))],
    ["comic", "tales.cbz", () => half(zip({ "1.png": STORY }))],
    ["Word document", "tales.docx", () => half(zip({ "word/document.xml": STORY }))],
    ["PDF", "tales.pdf", () => pdfBytes(60)],
    ["PDF inside a ZIP", "tales.zip", async () => zip({ "tales.pdf": await pdfBytes(60) })],
  ])("is named as damaged: %s", async (_, name, bytes) => {
    const failure = await failureOf(await bytes(), name);
    expect(failure.message).toBe(DAMAGED);
    expect(failure.cause).toBeInstanceOf(Error);
    expect(logged.mock.calls).toEqual([[failure.cause]]);
  });

  it("keeps what the parser said as the cause", async () => {
    const failure = await failureOf(half(zip({ "tales.txt": STORY })), "tales.zip");
    expect((failure.cause as Error).message).toBe("invalid zip data");
  });

  it("is named in the reader's language", async () => {
    setActiveLocale("cs");
    const failure = await failureOf(half(zip({ "tales.txt": STORY })), "tales.zip");
    expect(failure.message).toBe(
      "Tento soubor je poškozený nebo neúplný, takže ho Pageturn nemůže otevřít. Stáhněte nebo zkopírujte ho znovu a otevřete novou kopii.",
    );
  });
});

describe("a message of the app's own stays", () => {
  it.each([
    ["tales.xyz", STORY, "tales.xyz"],
    ["tales.cbz", zip({ "notes.txt": STORY }), "This archive contains no images."],
    ["tales.fbz", zip({ "notes.txt": STORY }), "This archive contains no FB2 file."],
    ["tales.zip", zip({ "a.xyz": STORY }), "holds no book I can open (1 × .xyz)"],
    ["tales.html", strToU8("<html></html>"), "This HTML file is empty."],
    ["tales.txt", strToU8("  "), "This text file is empty."],
    ["tales.odt", zip({ "notes.txt": STORY }), "This document is empty."],
  ])("for %s", async (name, bytes, message) => {
    const failure = await failureOf(bytes, name);
    expect(failure.message).toContain(message);
    expect(failure.message).not.toBe(DAMAGED);
    expect(logged).not.toHaveBeenCalled();
  });
});

describe("an archive with a password", () => {
  it("is not called damaged when it is a ZIP", async () => {
    expect((await failureOf(lockedZip({ "tales.txt": STORY }), "tales.zip")).message).toBe(LOCKED);
  });

  it.each(["ERAR_MISSING_PASSWORD", "ERAR_BAD_PASSWORD"] as const)(
    "is not called damaged when the RAR reader says %s",
    async (reason) => {
      vi.stubGlobal("fetch", async () => new Response("wasm"));
      vi.mocked(createExtractorFromData).mockRejectedValue(new UnrarError(reason, "password"));
      expect((await failureOf(RAR, "tales.cbr")).message).toBe(LOCKED);
    },
  );

  it("leaves other RAR failures damaged", async () => {
    vi.stubGlobal("fetch", async () => new Response("wasm"));
    vi.mocked(createExtractorFromData).mockRejectedValue(new UnrarError("ERAR_BAD_DATA", "bad"));
    expect((await failureOf(RAR, "tales.cbr")).message).toBe(DAMAGED);
  });
});

describe("a format whose decoder cannot be loaded", () => {
  const NEEDS_CONNECTION =
    "Pageturn needs an internet connection the first time it opens this type of file. Connect, then open the file again.";
  const DJVU = strToU8("AT&TFORM\x00\x00\x00\x00DJVU rest", true);
  const offline = async () => {
    throw new TypeError("Failed to fetch");
  };
  const answerScript = (event: "load" | "error") =>
    vi.spyOn(document.head, "append").mockImplementation((script) => {
      queueMicrotask(() => (script as HTMLScriptElement).dispatchEvent(new Event(event)));
    });

  it("asks for a connection for a CBR, then opens it once the connection is back", async () => {
    vi.stubGlobal("fetch", offline);
    const failure = await failureOf(RAR, "tales.cbr");
    expect(failure.message).toBe(NEEDS_CONNECTION);
    expect(failure.cause).toBeInstanceOf(TypeError);

    vi.stubGlobal("fetch", async () => new Response("wasm"));
    vi.mocked(createExtractorFromData).mockResolvedValue({
      extract: () => ({ files: [{ fileHeader: { name: "tales.txt", flags: {} }, extraction: STORY }] }),
    } as never);
    expect((await openBook(file(RAR), "tales.cbr")).format).toBe("txt");
  });

  it("asks for a connection when the address of the decoder answers with an error page", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>", { status: 503 }));
    expect((await failureOf(RAR, "tales.rar")).message).toBe(NEEDS_CONNECTION);
  });

  it("asks for a connection for a DjVu, then opens it once the connection is back", async () => {
    configureAssets({ djvuScript: "/djvu.js" });
    const append = answerScript("error");
    expect((await failureOf(DJVU, "tales.djvu")).message).toBe(NEEDS_CONNECTION);
    append.mockRestore();

    const task = (value: unknown) => ({ run: async () => value });
    vi.stubGlobal("DjVu", {
      Worker: class {
        createDocument = async () => undefined;
        terminate = () => undefined;
        doc = { getPagesQuantity: () => task(3), getContents: () => task(null) };
      },
    });
    const working = answerScript("load");
    expect(await openBook(file(DJVU), "tales.djvu")).toMatchObject({ format: "djvu", pageCount: 3 });
    working.mockRestore();
  });

  it("still names a damaged DjVu as damaged", async () => {
    configureAssets({ djvuScript: "/djvu.js" });
    const working = answerScript("load");
    vi.stubGlobal("DjVu", {
      Worker: class {
        createDocument = async () => {
          throw new Error("bad chunk");
        };
        terminate = () => undefined;
      },
    });
    expect((await failureOf(DJVU, "tales.djvu")).message).toBe(DAMAGED);
    working.mockRestore();
  });
});
