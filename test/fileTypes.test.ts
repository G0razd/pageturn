import { describe, expect, it } from "vitest";
import { ACCEPTED_EXTENSIONS } from "../src/book/open.ts";
import { FILE_TYPES, extensionsOf, fileHandlers } from "../src/fileTypes.ts";

const script = Object.values(
  import.meta.glob<string>("../public/windows/pageturn-file-icons.ps1", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
).join("");
const shippedIcons = Object.keys(import.meta.glob("../public/file-icons/*")).map((path) =>
  path.replace("../public/", ""),
);
const scriptIcons = Object.fromEntries(
  [...script.matchAll(/"([a-z0-9]+)" = "([a-z0-9]+)"/g)].map((match) => [`.${match[1]}`, match[2]]),
);
const handled = FILE_TYPES.flatMap((type) => extensionsOf(type).map((extension) => [extension, type.id]));

describe("file types", () => {
  it("offers every picker extension to the system, except the double .fb2.zip", () => {
    const offered = handled.map(([extension]) => extension);
    expect(ACCEPTED_EXTENSIONS.filter((extension) => !offered.includes(extension))).toEqual([".fb2.zip"]);
    expect(new Set(offered).size).toBe(offered.length);
  });

  it("ships an svg, png and ico for every type", () => {
    const missing = FILE_TYPES.flatMap((type) =>
      ["svg", "png", "ico"]
        .map((kind) => `file-icons/${type.id}.${kind}`)
        .filter((path) => !shippedIcons.includes(path)),
    );
    expect(missing).toEqual([]);
  });

  it("gives the Windows icon script the same icon for each extension", () => {
    expect(scriptIcons).toEqual(Object.fromEntries(handled));
  });

  it("builds one manifest handler per type with its icons", () => {
    const [mobi] = fileHandlers(FILE_TYPES);
    expect(fileHandlers(FILE_TYPES)).toHaveLength(16);
    expect(mobi).toEqual({
      action: "/",
      accept: { "application/x-mobipocket-ebook": [".mobi", ".azw", ".prc"] },
      icons: [
        { src: "/file-icons/mobi.png", sizes: "256x256", type: "image/png" },
        { src: "/file-icons/mobi.svg", sizes: "any", type: "image/svg+xml" },
      ],
      launch_type: "single-client",
    });
  });
});
