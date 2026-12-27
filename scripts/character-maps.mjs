import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const manifest = createRequire(import.meta.url).resolve("pdfjs-dist/package.json");
const folder = join(dirname(manifest), "cmaps");
const { version } = JSON.parse(readFileSync(manifest, "utf8"));

export const appMapsFolder = `assets/cmaps-${version}/`;

export const characterMapsCache = {
  urlPattern: /\/cmaps-[^/]+\/[^/]+\.bcmap$/,
  handler: "CacheFirst",
  options: { cacheName: "character-maps" },
};

export function characterMaps(target = appMapsFolder) {
  const names = readdirSync(folder);
  return {
    name: "pageturn-character-maps",
    config: () => ({ define: { "import.meta.env.CHARACTER_MAPS": JSON.stringify(`/${target}`) } }),
    configureServer({ middlewares }) {
      middlewares.use(`/${target}`, (request, response, next) => {
        const name = request.url.slice(1).replace(/[?].*$/, "");
        if (!names.includes(name)) return next();
        response.setHeader("Content-Type", "application/octet-stream");
        response.end(readFileSync(join(folder, name)));
      });
    },
    generateBundle() {
      for (const name of names)
        this.emitFile({ type: "asset", fileName: target + name, source: readFileSync(join(folder, name)) });
    },
  };
}
