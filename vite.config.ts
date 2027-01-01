import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { characterMaps, characterMapsCache } from "./scripts/character-maps.mjs";
import { featureOn } from "./src/features/flags.ts";
import { missingOperator } from "./src/features/operator.ts";
import { withVisitCounter } from "./src/features/visitCounter.ts";
import { FILE_TYPES, fileHandlers } from "./src/fileTypes.ts";
import { FONT_ADDRESS } from "./src/fontAddress.ts";

const SEO_PAGE_PATH =
  /^\/(?:mobi-reader|epub-reader|azw3-reader|pdf-reader|djvu-reader|fb2-reader|cbz-cbr-comic-reader|how-to-open-mobi-files|embed-ebook-reader|install-ebook-app|about|support|privacy|terms|convert|blog|[a-z]{2}\/[a-z0-9-]+|[a-z0-9]+-to-[a-z0-9]+)(?:\/|$)/;

const DESCRIPTION =
  "Free online e-book reader for MOBI, EPUB, AZW3, PDF and DjVu: animated page-flip book, continuous web view, images, chapters, links and full-text search. Private, works offline.";

const visitCounter = (enabled: boolean): Plugin => ({
  name: "pageturn-visit-counter",
  transformIndexHtml: (html) => withVisitCounter(html, enabled),
});

const flag = (mode: string, name: string) => featureOn(loadEnv(mode, ".", "VITE_")[name]);

const LEGAL_PAGES = {
  privacy: "privacy/index.html",
  terms: "terms/index.html",
  privacyCs: "cs/ochrana-soukromi/index.html",
  termsCs: "cs/podminky/index.html",
};

function legalPages(mode: string) {
  const env = loadEnv(mode, ".", "VITE_");
  const missing = missingOperator(env);
  if (missing.length > 0) throw new Error(`Accounts and the sign-up list also need ${missing.join(" and ")}`);
  return env.VITE_SYNC_URL ? LEGAL_PAGES : {};
}

export default defineConfig(({ mode }) => ({
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        ...(flag(mode, "VITE_SUPPORT_PAGE") ? { support: "support/index.html" } : {}),
        ...legalPages(mode),
      },
    },
  },
  plugins: [
    react(),
    characterMaps(),
    visitCounter(flag(mode, "VITE_VISIT_COUNTER")),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icon.svg", "apple-touch-icon.png", "og-image.png"],
      manifest: {
        id: "/",
        name: "Pageturn — e-book reader",
        short_name: "Pageturn",
        description: DESCRIPTION,
        lang: "en",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "any",
        theme_color: "#1d1915",
        background_color: "#f5efe3",
        categories: ["books", "education", "productivity"],
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
        ],
        file_handlers: fileHandlers(FILE_TYPES),
        launch_handler: { client_mode: "focus-existing" },
      },
      workbox: {
        clientsClaim: true,
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,ico,woff2}"],
        globIgnores: [
          "**/unrar*.wasm",
          "404.html",
          "*/*/index.html",
          "vendor/**",
          "file-icons/**",
          "windows/**",
          "*/index.html",
          "blog/**",
          "*/blog/**",
          "seo.css",
        ],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//, /^\/vendor\//, SEO_PAGE_PATH],
        runtimeCaching: [
          {
            urlPattern: FONT_ADDRESS,
            handler: "CacheFirst",
            options: {
              cacheName: "fonts",
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: /(?:\.wasm$|\/vendor\/)/,
            handler: "CacheFirst",
            options: { cacheName: "wasm" },
          },
          characterMapsCache,
          {
            urlPattern: /\/samples\//,
            handler: "CacheFirst",
            options: { cacheName: "samples" },
          },
        ],
      },
    }),
  ],
}));
