import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const LICENCE_FILE = /^(?:licen[cs]e|copying|notice)(?:[.-].*)?$/i;
const EXTRA = {
  "node-unrar-js": `The bundled unrar.wasm is compiled from the UnRAR source code by Alexander L. Roshal, which is
free to use and distribute. The UnRAR code may not be used to develop a RAR (WinRAR) compatible
archiver and may not be used to re-create the RAR compression algorithm, which is proprietary.`,
};

export function packageRoot(id) {
  const file = id.replace(/^\0+/, "").replaceAll("\\", "/");
  const match = /^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(file);
  return match ? match[1] : null;
}

function describe(root) {
  const { name, version, license, licenses } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const declared = license ?? licenses?.map(({ type }) => type).join(" OR ") ?? "see the text below";
  const texts = readdirSync(root)
    .filter((file) => LICENCE_FILE.test(file))
    .map((file) => readFileSync(join(root, file), "utf8").trim());
  return { name, version, text: [`${name} ${version} (${declared})`, EXTRA[name], ...texts].filter(Boolean) };
}

export function collectNotices(moduleIds) {
  const roots = new Set(
    moduleIds.map(packageRoot).filter((root) => root && existsSync(join(root, "package.json"))),
  );
  const packages = [...roots].map(describe).sort((a, b) => a.name.localeCompare(b.name));
  const unique = packages.filter(
    (item, index) => index === packages.findIndex((other) => other.text[0] === item.text[0]),
  );
  return `pageturn-reader contains code from these packages.\n\n${unique
    .map(({ text }) => text.join("\n\n"))
    .join(`\n\n${"-".repeat(80)}\n\n`)}\n`;
}
