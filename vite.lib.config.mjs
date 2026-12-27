import { copyFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { characterMaps } from "./scripts/character-maps.mjs";
import { collectNotices } from "./scripts/third-party-notices.mjs";

const packageLicences = () => ({
  name: "pageturn-package-licences",
  generateBundle(_options, bundle) {
    const ids = Object.values(bundle).flatMap((item) => (item.type === "chunk" ? item.moduleIds : []));
    this.emitFile({
      type: "asset",
      fileName: "THIRD-PARTY-NOTICES.txt",
      source: collectNotices([...ids, ...this.getModuleIds()]),
    });
    copyFileSync("LICENSE", "package/LICENSE");
  },
});

export default defineConfig({
  base: "./",
  publicDir: false,
  plugins: [react(), characterMaps("cmaps/"), packageLicences()],
  build: {
    outDir: "package/dist",
    emptyOutDir: true,
    target: "es2022",
    lib: { entry: "src/package/index.ts", formats: ["es"], fileName: "index", cssFileName: "style" },
    rollupOptions: {
      external: /^react(?:-dom)?(?:\/|$)/,
      output: {
        banner: (chunk) => (chunk.isEntry ? '"use client";' : ""),
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: (asset) =>
          asset.names.some((name) => name.endsWith(".css"))
            ? "[name][extname]"
            : "assets/[name]-[hash][extname]",
      },
    },
  },
});
