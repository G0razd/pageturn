import { cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const PACKED_FILES = [
  ["public/icon.svg", "icon.svg"],
  ["public/vendor/djvu", "vendor/djvu"],
  ["LICENSE", "licences/pageturn.txt"],
  ["app/fonts/OFL-Inter.txt", "licences/inter.txt"],
  ["app/fonts/OFL-Literata.txt", "licences/literata.txt"],
];

const LICENCE_NAMES = ["LICENSE", "LICENSE.md", "LICENSE.txt", "license", "license.md"];

const libraryLicences = () =>
  Object.keys(JSON.parse(readFileSync("package.json", "utf8")).dependencies).flatMap((library) => {
    const name = LICENCE_NAMES.find((file) => existsSync(join("node_modules", library, file)));
    return name
      ? [[join("node_modules", library, name), `licences/${library.replaceAll(/[@/]/g, "-")}.txt`]]
      : [];
  });

export const packedFiles = (output) => ({
  name: "pageturn-packed-files",
  apply: "build",
  writeBundle() {
    for (const [from, to] of [...PACKED_FILES, ...libraryLicences()]) {
      const target = join(output, to);
      mkdirSync(dirname(target), { recursive: true });
      cpSync(from, target, { recursive: true });
    }
  },
});
