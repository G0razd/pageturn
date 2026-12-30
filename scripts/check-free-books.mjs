import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { peopleInRecord, rightsProblems } from "./free-book-rights.mjs";

const BOOKS_DIR = fileURLToPath(new URL("../src/catalog/books/", import.meta.url));
const EXCEPTIONS = JSON.parse(readFileSync(new URL("free-book-exceptions.json", import.meta.url), "utf8"));
const PROXY = "https://pageturn-ebook-reader.vercel.app/api/fetch?url=";
const TIMEOUT_MS = 30_000;
const CONCURRENCY = 4;

const args = process.argv.slice(2);
const skipProxy = args.includes("--no-proxy");
const languages = args.filter((arg) => !arg.startsWith("--"));

const files = readdirSync(BOOKS_DIR)
  .filter((name) => name.endsWith(".json") && name !== "schema.json")
  .map((name) => name.replace(/\.json$/, ""))
  .filter((language) => languages.length === 0 || languages.includes(language));

if (files.length === 0) {
  console.error(`No book file for ${languages.join(", ")} in src/catalog/books/.`);
  process.exit(1);
}

const books = files.flatMap(
  (language) => JSON.parse(readFileSync(`${BOOKS_DIR}${language}.json`, "utf8")).books,
);

const isZip = (bytes) => bytes[0] === 0x50 && bytes[1] === 0x4b;
const isImage = (type) => type.startsWith("image/");

async function probe(url, kind) {
  try {
    const response = await fetch(url, {
      headers: { Range: "bytes=0-3", "User-Agent": "pageturn-free-books-check" },
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();
      return `HTTP ${response.status}`;
    }
    const type = response.headers.get("content-type") ?? "";
    const reader = response.body?.getReader();
    const first = reader ? (await reader.read()).value : undefined;
    await reader?.cancel();
    if (kind === "epub" && !(first && isZip(first))) return `not an EPUB (${type || "no content type"})`;
    if (kind === "cover" && !isImage(type)) return `not an image (${type || "no content type"})`;
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

async function checkRights(book) {
  const number = /^gutenberg-([0-9]+)$/.exec(book.id)?.[1];
  if (!number) return ["rights: only Project Gutenberg records can be checked"];
  const url = `https://www.gutenberg.org/cache/epub/${number}/pg${number}.rdf`;
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "pageturn-free-books-check" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return [`rights: HTTP ${response.status} ${url}`];
    const people = peopleInRecord(await response.text());
    return rightsProblems(people, EXCEPTIONS[book.id], new Date().getUTCFullYear()).map(
      (problem) => `rights: ${problem} ${url}`,
    );
  } catch (error) {
    return [`rights: ${error instanceof Error ? error.message : String(error)} ${url}`];
  }
}

async function check(book) {
  const checks = [
    ["epub", book.url, "epub"],
    ["cover", book.cover, "cover"],
    ...(skipProxy ? [] : [["proxy", `${PROXY}${encodeURIComponent(book.url)}`, "epub"]]),
  ];
  const problems = await checkRights(book);
  for (const [label, url, kind] of checks) {
    const problem = await probe(url, kind);
    if (problem) problems.push(`${label}: ${problem} ${url}`);
  }
  return { book, problems };
}

const results = [];
let next = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (next < books.length) {
      const book = books[next++];
      const result = await check(book);
      results.push(result);
      console.log(`${result.problems.length ? "FAIL" : "ok  "} ${book.language} ${book.id} ${book.title}`);
      for (const problem of result.problems) console.log(`       ${problem}`);
    }
  }),
);

const failed = results.filter((result) => result.problems.length > 0);
console.log(
  `\n${books.length - failed.length} of ${books.length} books ok${skipProxy ? " (proxy not checked)" : ""}.`,
);
if (failed.length > 0) {
  console.log(`Failed: ${failed.map((result) => result.book.id).join(", ")}`);
  process.exit(1);
}
