import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { characterMaps } from "./scripts/character-maps.mjs";
import { packedFiles } from "./scripts/packed-files.mjs";

const OUTPUT = "dist-app";

export default defineConfig(({ command }) => ({
  root: "app",
  envDir: "..",
  publicDir: command === "build" ? false : "../public",
  define: { "import.meta.env.APP_ONLY": "true" },
  server: { port: 5190, strictPort: true },
  build: { outDir: `../${OUTPUT}`, emptyOutDir: true },
  plugins: [react(), characterMaps(), packedFiles(OUTPUT)],
}));
