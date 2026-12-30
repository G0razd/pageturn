import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const PACKED_FILES = ["icon.svg", "vendor/djvu"];

export const packedFiles = (output) => ({
  name: "pageturn-packed-files",
  apply: "build",
  writeBundle() {
    for (const name of PACKED_FILES) {
      const target = join(output, name);
      mkdirSync(dirname(target), { recursive: true });
      cpSync(join("public", name), target, { recursive: true });
    }
  },
});
