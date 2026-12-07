import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const DESCRIPTION =
  "Free online e-book reader for MOBI, EPUB, AZW3 and PDF: animated page-flip book, continuous web view, images, chapters, links and full-text search. Private, works offline.";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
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
        file_handlers: [
          {
            action: "/",
            accept: {
              "application/x-mobipocket-ebook": [".mobi", ".azw", ".prc"],
              "application/vnd.amazon.ebook": [".azw3"],
              "application/epub+zip": [".epub"],
              "application/pdf": [".pdf"],
            },
          },
        ],
        launch_handler: { client_mode: "focus-existing" },
      },
      workbox: {
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,ico,woff2}"],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: "/index.html",
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//,
            handler: "CacheFirst",
            options: {
              cacheName: "fonts",
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: /\/samples\//,
            handler: "CacheFirst",
            options: { cacheName: "samples" },
          },
        ],
      },
    }),
  ],
});
